import { Component,OnInit,OnDestroy,ChangeDetectionStrategy } from '@angular/core';
import { trigger,transition,style,animate } from '@angular/animations';
import { Subscription } from 'rxjs';
import { Toaster,ToastMessage } from './toaster';

@Component({
    selector: 'app-toast',
    templateUrl: './toast.html',
    styleUrls: ['./toast.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    animations: [
        trigger('slideIn', [
            transition(':enter', [
                style({ transform: 'translateY(-10px)', opacity: 0 }),
                animate('220ms cubic-bezier(.2,.8,.2,1)', style({ transform: 'none', opacity: 1 }))
            ]),
            transition(':leave', [
                animate('160ms ease-in', style({ opacity: 0 }))
            ])
        ])
    ]
})
export class Toast implements OnInit, OnDestroy {

  toasts: ToastMessage[] = [];
  private subscription: Subscription = new Subscription();

  constructor(private toastService: Toaster) {}

  ngOnInit(): void {
    this.subscription = this.toastService.toasts$.subscribe(toasts => {
      this.toasts = toasts;
    });
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  closeToast(id: string): void {
    this.toastService.removeToast(id);
  }
}