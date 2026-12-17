export const logger = {
  info(event, details = {}) {
    console.log(
      JSON.stringify({ level: 'info', time: new Date().toISOString(), event, ...details }),
    );
  },
  error(event, error) {
    console.error(
      JSON.stringify({
        level: 'error',
        time: new Date().toISOString(),
        event,
        name: error?.name,
        code: error?.code,
      }),
    );
  },
};
