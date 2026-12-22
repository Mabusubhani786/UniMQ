import "server-only"

import { notFound } from "next/navigation"
import { connectionStatus } from "@/server/workbench/broker"
import { ApiError } from "@/server/workbench/input"
import {
  getProfile,
  publicProfile,
  withDatabase,
} from "@/server/workbench/profiles"

export function profileForPage(profileId: string) {
  try {
    return {
      ...withDatabase((db) => publicProfile(getProfile(db, profileId)), true),
      connection: connectionStatus(profileId),
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound()
    throw error
  }
}
