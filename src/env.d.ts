/// <reference types="astro/client" />

import type { AccessIdentity } from './lib/access';

declare global {
  namespace App {
    interface Locals {
      /** Set by middleware for verified admin requests only. */
      admin?: AccessIdentity;
    }
  }
}

export {};
