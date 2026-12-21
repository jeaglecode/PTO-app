import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';


@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<main><router-outlet (activate)="focusPage()"></router-outlet></main>`,
})
export class AppComponent {
  focusPage() {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('main h1')?.focus());
  }

  title = 'pto-planner';
}
