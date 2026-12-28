import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Toaster } from './toaster';

@Component({
  selector: 'app-toast',
  templateUrl: './toast.html',
  styleUrl: './toast.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Toast {
  protected readonly toaster = inject(Toaster);
}
