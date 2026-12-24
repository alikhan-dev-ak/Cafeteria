// Image upload (menu photos). Extension is derived from the verified MIME type, never from the filename.
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { AppError } = require('./errors');

const dir = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(dir, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

module.exports = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + EXT[file.mimetype]),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(new AppError('Only JPG, PNG or WebP images are allowed', 400))),
});
