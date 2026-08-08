import { type ReactNode, useEffect } from "react";
import { startJobRunner } from "./runner";

export function JobRunnerProvider({ children }: { children: ReactNode }) {
  useEffect(() => startJobRunner(), []);
  return <>{children}</>;
}
