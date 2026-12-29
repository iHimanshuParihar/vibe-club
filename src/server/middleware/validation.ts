export const isPlainObject = (
  value: unknown
): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const readJsonObject = async (c: {
  req: { json: () => Promise<unknown> };
}): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await c.req.json();
    if (!isPlainObject(body)) return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body)) {
      out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
};
