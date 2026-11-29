
const multer = require('multer');
const { AppError } = require('./errors');

const EXT = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true
};

module.exports = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    if (EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new AppError('Only JPG, PNG or WebP images are allowed', 400));
    }
  }
});
