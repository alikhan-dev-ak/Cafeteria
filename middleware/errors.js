// Shared error type + async wrapper + final error handler.
class AppError extends Error {
  constructor(message, status = 400, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const notFound = (req, res, next) => {
  if (req.path.startsWith('/api')) return next(new AppError('Endpoint not found', 404));
  return res.status(404).sendFile(require('path').join(__dirname, '..', 'public', 'index.html'));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON body'; }
  if (err.type === 'entity.too.large') { status = 413; message = 'Request body too large'; }
  if (err.code === 'ER_DUP_ENTRY') { status = 409; message = 'That record already exists'; }
  if (err.code === 'ER_ROW_IS_REFERENCED_2') { status = 409; message = 'This record is in use and cannot be deleted'; }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') { status = 400; message = 'A referenced record does not exist'; }
  if (err.name === 'MulterError') { status = 400; message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 2 MB or smaller' : err.message; }
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') { status = 401; message = 'Please sign in again'; }

  if (status >= 500) {
    console.error('[error]', req.method, req.originalUrl, err);
    message = process.env.NODE_ENV === 'production' ? 'Something went wrong on our side. Please try again.' : message;
  }
  res.status(status).json({ message, errors: err.errors });
};

module.exports = { AppError, asyncHandler, notFound, errorHandler };
