// Allow room for years of entries and optional diary thumbnails.
export const maxBackupBytes = 64 * 1024 * 1024
// AES-GCM appends a 16-byte tag. The small JSON header contains the IV and salt.
export const maxEnvelopeBytes = 4 * Math.ceil((maxBackupBytes + 16) / 3) + 1024
