import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Navbar } from '../components/Navbar';
import { I18nProvider } from '../i18n/I18nContext';
import { LOCALES } from '../i18n/translations';

describe('LanguageToggle & i18n ordering', () => {
  it('lists languages in order: English (default), French, Spanish, German, Russian', () => {
    expect(LOCALES.map((l) => l.code)).toEqual(['en', 'fr', 'es', 'de', 'ru']);
  });

  it('places icon-only language button 2nd rightmost in Navbar and switches UI language', () => {
    window.localStorage.clear();
    render(
      <I18nProvider>
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </I18nProvider>
    );

    const nav = screen.getByRole('navigation', { name: 'Primary' });
    const controls = nav.querySelectorAll('a, button');
    expect(controls[controls.length - 2].getAttribute('aria-haspopup')).toBe('menu');

    fireEvent.click(controls[controls.length - 2]);
    const items = screen.getAllByRole('menuitemradio');
    expect(items.map((el) => el.textContent)).toEqual([
      'English',
      'Français',
      'Español',
      'Deutsch',
      'Русский',
    ]);

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' }));
    expect(screen.getByText('Galerie')).toBeTruthy();
    expect(document.documentElement.lang).toBe('fr');
  });
});
