import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { AuthContext } from "@/contexts/auth-state";
import { confirmInApp, type ConfirmOptions } from "@/lib/in-app-dialog";

const ConfirmContext = createContext<(options: ConfirmOptions, signal: AbortSignal) => Promise<boolean>>(
  async () => false,
);

export function ConfirmActionProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const auth = useContext(AuthContext);
  const scope = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    const current = new AbortController();
    scope.current = current;
    return () => current.abort();
  }, [location.key, auth?.currentSchoolId, auth?.user?.id]);

  return (
    <ConfirmContext.Provider value={(options, signal) => {
      const current = scope.current;
      return current ? confirmInApp(options, signal, current.signal) : Promise.resolve(false);
    }}>
      {children}
    </ConfirmContext.Provider>
  );
}

export function useConfirmAction() {
  const request = useContext(ConfirmContext);
  const controller = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    const lifetime = new AbortController();
    controller.current = lifetime;
    return () => lifetime.abort();
  }, []);
  return (options: ConfirmOptions) => {
    const signal = controller.current?.signal;
    return signal ? request(options, signal) : Promise.resolve(false);
  };
}
