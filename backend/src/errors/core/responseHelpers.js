export const sendSuccess = (
  res,
  data,
  message = 'Operation completed successfully',
  statusCode = 200,
  metadata = {}
) => {
  res.status(statusCode).json({
    ...metadata,
    success: true,
    data,
    message
  });
};
