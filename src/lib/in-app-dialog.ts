import "./in-app-dialog.css";

export type ConfirmOptions = {
  title: string;
  description: string;
  action: string;
  destructive?: boolean;
};

let activeDialog: HTMLDialogElement | null = null;

function sessionScope() {
  try {
    return [
      window.location.href,
      localStorage.getItem("auth_token"),
      sessionStorage.getItem("academixy_school_test_token"),
    ].join("\n");
  } catch {
    return window.location.href;
  }
}

/** An in-page modal with an explicit safe default and no browser-chrome fallback. */
export function confirmInApp(
  options: ConfirmOptions,
  requestSignal?: AbortSignal,
  scopeSignal?: AbortSignal,
): Promise<boolean> {
  if (activeDialog || requestSignal?.aborted || scopeSignal?.aborted) return Promise.resolve(false);
  const dialog = document.createElement("dialog");
  if (typeof dialog.showModal !== "function") return Promise.resolve(false);

  const scope = sessionScope();
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const heading = document.createElement("h2");
  heading.id = "acx-confirm-title";
  heading.textContent = options.title;
  const description = document.createElement("p");
  description.id = "acx-confirm-description";
  description.textContent = options.description;

  const footer = document.createElement("div");
  footer.className = "acx-confirm-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.autofocus = true;
  const accept = document.createElement("button");
  accept.type = "button";
  accept.className = "acx-confirm-primary";
  accept.textContent = options.action;
  footer.append(cancel, accept);

  dialog.className = "acx-confirm";
  dialog.dataset.destructive = String(options.destructive === true);
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-labelledby", heading.id);
  dialog.setAttribute("aria-describedby", description.id);
  dialog.append(heading, description, footer);

  return new Promise(resolve => {
    let settled = false;
    let timer: number | undefined;
    const close = () => finish(false);
    const checkScope = () => { if (sessionScope() !== scope) close(); };

    function finish(confirmed: boolean) {
      if (settled) return;
      settled = true;
      const current = sessionScope() === scope;
      window.clearInterval(timer);
      window.removeEventListener("popstate", checkScope);
      window.removeEventListener("storage", checkScope);
      window.removeEventListener("pagehide", close);
      requestSignal?.removeEventListener("abort", close);
      scopeSignal?.removeEventListener("abort", close);
      if (dialog.open) dialog.close();
      dialog.remove();
      activeDialog = null;
      resolve(confirmed && current && !requestSignal?.aborted && !scopeSignal?.aborted);
      if (current && trigger?.isConnected) {
        // A caller may hold its trigger disabled until its confirmation lease is released.
        const restoreFocus = (attempts: number) => {
          if (activeDialog || !trigger.isConnected || sessionScope() !== scope) return;
          if (document.activeElement !== document.body && document.activeElement !== trigger) return;
          if (!trigger.matches(":disabled")) trigger.focus({ preventScroll: true });
          else if (attempts > 0) window.requestAnimationFrame(() => restoreFocus(attempts - 1));
        };
        window.requestAnimationFrame(() => restoreFocus(8));
      }
    }

    dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
    dialog.addEventListener("close", close);
    cancel.addEventListener("click", close);
    accept.addEventListener("click", () => finish(true));
    window.addEventListener("popstate", checkScope);
    window.addEventListener("storage", checkScope);
    window.addEventListener("pagehide", close);
    requestSignal?.addEventListener("abort", close, { once: true });
    scopeSignal?.addEventListener("abort", close, { once: true });
    timer = window.setInterval(checkScope, 100);

    activeDialog = dialog;
    document.body.append(dialog);
    try {
      dialog.showModal();
      cancel.focus({ preventScroll: true });
    } catch {
      close();
    }
  });
}
