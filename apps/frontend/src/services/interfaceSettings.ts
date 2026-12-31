import {
  CSRF_HEADER,
  INTERFACE_SETTINGS_PATH,
  isInterfaceSettings,
  type InterfaceSettings,
  type InterfaceValues,
} from '@office/shared';

/** Undefined if the backend doesn't answer. */
export async function loadInterfaceSettings(): Promise<
  InterfaceSettings | undefined
> {
  try {
    const response = await fetch(INTERFACE_SETTINGS_PATH, {
      cache: 'no-store',
    });
    const body: unknown = response.ok ? await response.json() : undefined;
    return isInterfaceSettings(body) ? body : undefined;
  } catch {
    return undefined;
  }
}

export async function saveInterfaceSettings(
  values: InterfaceValues,
  csrfToken: string,
): Promise<boolean> {
  try {
    const { ok } = await fetch(INTERFACE_SETTINGS_PATH, {
      method: 'PUT',
      // As text, because a logo is longer than other requests may be.
      headers: { 'content-type': 'text/plain', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify(values),
    });
    return ok;
  } catch {
    return false;
  }
}
