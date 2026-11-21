import { useContext } from "react";
import { AuthContext } from "./auth-state";

export type { User, UserRole } from "./auth-state";

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
