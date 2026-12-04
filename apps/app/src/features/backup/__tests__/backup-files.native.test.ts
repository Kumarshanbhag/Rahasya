import { placeOf } from '../backup-files.native';

// The file pickers themselves only run on a phone.
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('@/features/session/auto-lock', () => ({}));

it('tells Google Drive, Downloads and other folders apart by the app that provides them', () => {
  expect(placeOf('content://com.google.android.apps.docs.storage/tree/acc%3D1%3Bdoc%3Dencoded')).toBe('drive');
  expect(placeOf('content://com.android.externalstorage.documents/tree/primary%3ADownload')).toBe('downloads');
  expect(placeOf('content://com.android.providers.downloads.documents/tree/downloads')).toBe('downloads');
  expect(placeOf('content://com.android.externalstorage.documents/tree/1A2B-3C4D%3ABackups')).toBe('other');
});
