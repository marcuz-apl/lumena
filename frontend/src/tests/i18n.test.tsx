import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Navbar } from '../components/Navbar';
import { I18nProvider } from '../i18n/I18nContext';
import { LOCALES } from '../i18n/translations';

describe('LanguageToggle & i18n ordering', () => {
  it('lists all 11 LTR languages in order starting with English (default)', () => {
    expect(LOCALES.map((l) => l.code)).toEqual([
      'en', 'fr', 'es', 'de', 'ru', 'zh-CN', 'zh-TW', 'ja', 'ko', 'pt', 'it',
    ]);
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
      '简体中文',
      '繁體中文',
      '日本語',
      '한국어',
      'Português',
      'Italiano',
    ]);

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' }));
    expect(screen.getByText('Galerie')).toBeTruthy();
    expect(document.documentElement.lang).toBe('fr');
  });
});
