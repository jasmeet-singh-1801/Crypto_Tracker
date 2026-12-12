export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const NO_DATA = "The price service returned no usable data.";

export async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal });
  if (response.status === 404) throw new ApiError("This coin was not found.", 404);
  if (response.status === 402 || response.status === 429) {
    throw new ApiError("The price service's hourly request limit was reached. Try again later.", response.status);
  }
  if (!response.ok) throw new ApiError(`The price service returned an error (${response.status}).`, response.status);
  return response.json();
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
export const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
