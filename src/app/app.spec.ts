import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Route } from '@angular/router';
import { AppComponent } from './app';
import { routes } from './app.routes';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('deve dar a cada tela um título próprio na aba', () => {
    const screens: Route[] = routes
      .flatMap((route) => [route, ...(route.children ?? [])])
      .filter((route) => route.loadComponent && !route.children);
    const titles = screens.map((route) => route.title as string);
    expect(titles.every((title) => / · Aque$/.test(title))).toBeTrue();
    expect(new Set(titles).size).toBe(screens.length);
  });

  it('deve criar o componente raiz', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
