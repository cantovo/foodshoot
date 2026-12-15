/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

let cachedOAuthClientId: string | null = null;

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
].join(' ');

export interface DriveUser {
  displayName?: string;
  emailAddress?: string;
  photoLink?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface UploadedDriveFile {
  id: string;
  name: string;
  webViewLink?: string;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export async function getOAuthClientId(): Promise<string> {
  if (cachedOAuthClientId) return cachedOAuthClientId;
  try {
    const res = await fetch('/api/config/oauth');
    if (res.ok) {
      const data = (await res.json()) as { clientId?: string };
      if (typeof data.clientId === 'string' && data.clientId.trim()) {
        cachedOAuthClientId = data.clientId.trim();
        return cachedOAuthClientId;
      }
    }
  } catch {
    // Fall through to empty string
  }
  return '';
}

export async function requestDriveAccessToken(
  prompt: '' | 'consent' | 'select_account' = 'select_account'
): Promise<{ accessToken: string; expiresAt: number }> {
  const clientId = await getOAuthClientId();
  if (!clientId) {
    throw new Error('Google OAuth Client ID is not configured.');
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services failed to load. Please refresh and try again.');
  }

  return new Promise((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPES,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Google Drive authorization failed.'));
          return;
        }
        const expiresInSec = Number(response.expires_in || 3600);
        resolve({
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        });
      },
      error_callback: (err) => {
        reject(new Error(err?.message || err?.type || 'Authorization popup was closed or blocked.'));
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

export async function revokeDriveToken(accessToken: string): Promise<void> {
  try {
    window.google?.accounts?.oauth2?.revoke?.(accessToken);
  } catch {
    // Ignore revoke errors on client disconnect
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Drive error (${res.status}): ${text.slice(0, 200)}`);
  }
  return res;
}

export async function getDriveUserInfo(accessToken: string): Promise<DriveUser> {
  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink)',
    accessToken
  );
  const data = await res.json();
  return data.user || {};
}

export async function listDriveMenuFiles(
  accessToken: string,
  searchTerm = ''
): Promise<DriveFileItem[]> {
  const mimeFilter = [
    "mimeType = 'application/vnd.google-apps.spreadsheet'",
    "mimeType = 'application/vnd.google-apps.document'",
    "mimeType = 'text/plain'",
    "mimeType = 'text/markdown'",
    "mimeType = 'text/csv'",
  ].join(' or ');

  const escapedSearch = searchTerm.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const qParts = [`(${mimeFilter})`, 'trashed = false'];
  if (escapedSearch) {
    qParts.push(`name contains '${escapedSearch}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
  });

  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  const data = await res.json();
  return data.files || [];
}

export async function readDriveFileContent(
  accessToken: string,
  file: DriveFileItem
): Promise<string> {
  const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;

  const res = await driveFetch(url, accessToken);
  return res.text();
}

export async function getOrCreateStudioFolder(
  accessToken: string,
  folderName = 'Virtual Food Photographer'
): Promise<string> {
  const escaped = folderName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id,name)',
    pageSize: '1',
  });

  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  const searchData = await searchRes.json();
  if (searchData.files?.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  const created = await createRes.json();
  return created.id;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function uploadBlobToDrive(
  accessToken: string,
  options: {
    blob: Blob;
    fileName: string;
    mimeType: string;
    folderId?: string;
    description?: string;
  }
): Promise<UploadedDriveFile> {
  const metadata: Record<string, unknown> = {
    name: options.fileName,
    mimeType: options.mimeType,
  };
  if (options.folderId) {
    metadata.parents = [options.folderId];
  }
  if (options.description) {
    metadata.description = options.description;
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', options.blob);

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      body: form,
    }
  );

  return res.json();
}

export async function uploadDishImageToDrive(
  accessToken: string,
  options: {
    dataUrl: string;
    dishName: string;
    price?: string;
    description: string;
    style: string;
    folderId: string;
  }
): Promise<UploadedDriveFile> {
  const safeName = options.dishName.replace(/[/\\?%*:|"<>]/g, '-').trim() || 'dish';
  const safeStyle = options.style.replace(/[/\\?%*:|"<>]/g, '-');
  const fileName = `${safeName} (${safeStyle}).png`;
  const blob = dataUrlToBlob(options.dataUrl);
  const priceLine = options.price ? `Price: ${options.price}\n` : '';

  return uploadBlobToDrive(accessToken, {
    blob,
    fileName,
    mimeType: 'image/png',
    folderId: options.folderId,
    description: `${options.dishName}\n${priceLine}${options.description}`,
  });
}
