import { Entry } from "@napi-rs/keyring"
import { ApiError } from "./input.ts"

export function passwordHandle(secretId: string) {
  return `unimq-web:${secretId}`
}

function entry(handle: string) {
  return new Entry("UniMQ MQTT passwords", handle, {
    linux: { store: "secret-service" },
  })
}

export const passwordVault = {
  save(handle: string, password: string) {
    try {
      entry(handle).setPassword(password)
    } catch {
      throw new ApiError(
        503,
        "Unlock your system credential store to save the broker password"
      )
    }
  },
  read(handle: string) {
    let password: string | null
    try {
      password = entry(handle).getPassword()
    } catch {
      throw new ApiError(
        503,
        "Unlock your system credential store to use the saved broker password"
      )
    }
    if (password === null)
      throw new ApiError(
        409,
        "The saved broker password is unavailable. Enter it again in connection settings."
      )
    return password
  },
  remove(handle: string) {
    entry(handle).deletePassword()
  },
}
