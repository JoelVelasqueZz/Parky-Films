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
  const element = document.getElementById(id);
  if (element) bootstrap.Modal.getOrCreateInstance(element).show();
}

export function closeModal(id: string): void {
  const element = document.getElementById(id);
  if (element) bootstrap.Modal.getInstance(element)?.hide();
}
