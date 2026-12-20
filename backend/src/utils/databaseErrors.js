// A network error may leave a write's outcome unknown. Do not retry arbitrary
// mutations or delete newly uploaded media on the assumption that it failed.
const transientNames = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNotConnectedError',
  'MongoWaitQueueTimeoutError',
  'MongoOperationTimeoutError',
  'MongoPoolClearedError',
  'MongoTopologyClosedError',
  'MongoWriteConcernError',
]);

export function databaseUnavailable(error) {
  return (
    transientNames.has(error?.name) ||
    error?.code === 64 ||
    (error?.name === 'MongooseError' && /bufferCommands = false/.test(error.message)) ||
    error?.hasErrorLabel?.('RetryableWriteError') === true
  );
}
