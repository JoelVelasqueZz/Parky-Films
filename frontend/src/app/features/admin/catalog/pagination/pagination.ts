import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

/** Botones de página: la actual, dos a cada lado y los extremos */
@Component({
  selector: 'app-pagination',
  templateUrl: './pagination.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Pagination {
  readonly page = model.required<number>();
  readonly totalPages = input.required<number>();
  readonly label = input.required<string>();

  protected readonly nearby = computed(() => {
    const first = Math.max(1, this.page() - 2);
    const last = Math.min(this.totalPages(), this.page() + 2);
    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  });

  protected go(page: number): void {
    if (page >= 1 && page <= this.totalPages()) this.page.set(page);
  }
}
