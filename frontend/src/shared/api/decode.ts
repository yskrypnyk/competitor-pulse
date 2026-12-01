/**
 * Small readers that turn an API answer of type `unknown` into typed values. Each reader throws
 * an `Error` that names the field if the value does not have the expected type. Thus an answer
 * that does not agree with R8 fails at the boundary and not later in a component.
 */

function fail(field: string, expected: string): never {
  throw new Error(`The API answer is not valid: ${field} is not ${expected}.`);
}

export function readObject(value: unknown, field: string): object {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(field, 'an object');
  }
  return value;
}

export function readArray<T>(value: unknown, field: string, readItem: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) {
    fail(field, 'a list');
  }
  const items: readonly unknown[] = value;
  return items.map(readItem);
}

/** The own field `key` of `source`, or `undefined` if `source` does not have it. */
function fieldOf(source: object, key: string): unknown {
  if (!Object.hasOwn(source, key)) {
    return undefined;
  }
  const value: unknown = Reflect.get(source, key);
  return value;
}

export function readString(source: object, key: string): string {
  const value = fieldOf(source, key);
  return typeof value === 'string' ? value : fail(key, 'a string');
}

export function readNullableString(source: object, key: string): string | null {
  const value = fieldOf(source, key);
  return value === null ? null : readString(source, key);
}

export function readBoolean(source: object, key: string): boolean {
  const value = fieldOf(source, key);
  return typeof value === 'boolean' ? value : fail(key, 'a boolean');
}

export function readNullableInteger(source: object, key: string): number | null {
  const value = fieldOf(source, key);
  if (value === null) {
    return null;
  }
  return Number.isInteger(value) && typeof value === 'number' ? value : fail(key, 'an integer');
}

export function readEnum<E extends string>(source: object, key: string, values: readonly E[]): E {
  const value = fieldOf(source, key);
  const match = values.find((candidate) => candidate === value);
  return match ?? fail(key, `one of ${values.join(', ')}`);
}

export function readNullableEnum<E extends string>(
  source: object,
  key: string,
  values: readonly E[],
): E | null {
  return fieldOf(source, key) === null ? null : readEnum(source, key, values);
}

export function readField(source: object, key: string): unknown {
  return fieldOf(source, key);
}
