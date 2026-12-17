export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserError';
  }
}

export function requireCondition(condition, message) {
  if (!condition) throw new UserError(message);
}
