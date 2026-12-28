/** Ventanas de Bootstrap. Bootstrap se carga como script en `index.html` */
interface BootstrapModal {
  show(): void;
  hide(): void;
}

declare const bootstrap: {
  Modal: {
    getOrCreateInstance(element: Element): BootstrapModal;
    getInstance(element: Element): BootstrapModal | null;
  };
};

export function openModal(id: string): void {
  const element = find(id);
  if (element) bootstrap.Modal.getOrCreateInstance(element).show();
}

export function closeModal(id: string): void {
  const element = find(id);
  if (element) bootstrap.Modal.getInstance(element)?.hide();
}

// Las pruebas no cargan Bootstrap: sin él no hay ventana que abrir
function find(id: string): HTMLElement | null {
  return typeof bootstrap === 'undefined' ? null : document.getElementById(id);
}
