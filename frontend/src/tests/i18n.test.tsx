import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Navbar } from '../components/Navbar';
import { I18nProvider } from '../i18n/I18nContext';
import { LOCALES } from '../i18n/translations';

describe('LanguageToggle & i18n ordering', () => {
  it('lists all 11 LTR languages in order starting with English (default)', () => {
    expect(LOCALES.map((l) => l.code)).toEqual([
      'en', 'fr', 'es', 'de', 'ru', 'pt', 'it', 'zh-CN', 'zh-TW', 'ja', 'ko',
    ]);
  });

  it('places Sign In before icon-only language button (2nd rightmost) and switches UI language', () => {
    window.localStorage.clear();
    render(
      <I18nProvider>
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </I18nProvider>
    );

    const header = screen.getByRole('banner');
    const rightGroup = header.firstElementChild?.lastElementChild;
    const rightControls = rightGroup?.querySelectorAll('a, button') ?? [];
    expect(rightControls.length).toBe(3); // Sign In, Language, Theme
    expect(rightControls[0].textContent).toContain('Sign In');
    expect(rightControls[1].getAttribute('aria-haspopup')).toBe('menu');

    fireEvent.click(rightControls[1]);
    const items = screen.getAllByRole('menuitemradio');
    expect(items.map((el) => el.textContent)).toEqual([
      'English',
      'Français',
      'Español',
      'Deutsch',
      'Русский',
      'Português',
      'Italiano',
      '简体中文',
      '繁體中文',
      '日本語',
      '한국어',
    ]);

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' }));
    expect(screen.getByText('Galerie')).toBeTruthy();
    expect(screen.getByText('Connexion')).toBeTruthy();
    expect(document.documentElement.lang).toBe('fr');
  });
});
