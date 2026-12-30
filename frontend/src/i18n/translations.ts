export type Locale = 'en' | 'fr' | 'es' | 'de' | 'ru';

export interface LocaleMeta {
  code: Locale;
  label: string;
  nativeLabel: string;
}

export const LOCALES: LocaleMeta[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'ru', label: 'Russian', nativeLabel: 'Русский' },
];

export interface TranslationDict {
  badgeFree: string;
  navShowcase: string;
  navTemplates: string;
  navCreate: string;
  langMenuLabel: string;
  heroBadge: string;
  heroWatchFull: string;
  heroRemixData: string;
  heroStatTemplates: string;
  heroStatPrivacy: string;
  heroStatExport: string;
  galleryTitle: string;
  gallerySubtitle: string;
  catAll: string;
  catRaces: string;
  catLineBarPie: string;
  catMaps: string;
  catRelationships: string;
  catHierarchies: string;
  btnExplore: string;
  btnRemix: string;
  footerTagline: string;
  footerPrivacyBadge: string;
  footerExplore: string;
  footerCreate: string;
  footerExports: string;
  footerAdminPreview: string;
  footerTribute: string;
}

export const TRANSLATIONS: Record<Locale, TranslationDict> = {
  en: {
    badgeFree: 'Free Open Studio',
    navShowcase: 'Showcase',
    navTemplates: 'Templates',
    navCreate: 'Create',
    langMenuLabel: 'Select language',
    heroBadge: 'Featured Animated Showcase',
    heroWatchFull: 'Watch Full Stage',
    heroRemixData: 'Remix with Your Data',
    heroStatTemplates: '6 Templates',
    heroStatPrivacy: 'Local Privacy',
    heroStatExport: 'Free Export',
    galleryTitle: 'Curated Showcase Gallery',
    gallerySubtitle: 'Explore live visualizations or remix any dataset inside the Studio.',
    catAll: 'All Showcases',
    catRaces: 'Races & Time',
    catLineBarPie: 'Line / Bar / Pie',
    catMaps: 'Maps',
    catRelationships: 'Relationships',
    catHierarchies: 'Hierarchies',
    btnExplore: 'Explore',
    btnRemix: 'Remix',
    footerTagline:
      'A free, lightweight, open-to-the-world platform for interactive and animated data storytelling—created in tribute to the Georgia Tech MS in Data Analytics journey (2019–2022).',
    footerPrivacyBadge: 'Guest files (≤ 10 MB) stay local in your browser',
    footerExplore: 'Explore',
    footerCreate: 'Create',
    footerExports: 'Exports',
    footerAdminPreview: 'Admin Preview',
    footerTribute: 'Open data visualization tribute · Georgia Tech OMS Analytics (2019–2022)',
  },
  fr: {
    badgeFree: 'Studio Libre',
    navShowcase: 'Galerie',
    navTemplates: 'Modèles',
    navCreate: 'Créer',
    langMenuLabel: 'Choisir la langue',
    heroBadge: 'Visualisation à la une',
    heroWatchFull: 'Voir en plein écran',
    heroRemixData: 'Remixer vos données',
    heroStatTemplates: '6 modèles',
    heroStatPrivacy: 'Confidentialité locale',
    heroStatExport: 'Export gratuit',
    galleryTitle: 'Galerie de démonstrations',
    gallerySubtitle: 'Explorez des graphiques interactifs ou remixez n’importe quel jeu de données dans le Studio.',
    catAll: 'Tout',
    catRaces: 'Courses & Temps',
    catLineBarPie: 'Lignes / Barres / Secteurs',
    catMaps: 'Cartes',
    catRelationships: 'Relations',
    catHierarchies: 'Hiérarchies',
    btnExplore: 'Explorer',
    btnRemix: 'Remixer',
    footerTagline:
      'Une plateforme gratuite, légère et ouverte pour la narration visuelle interactive et animée — en hommage au parcours MS in Data Analytics à Georgia Tech (2019–2022).',
    footerPrivacyBadge: 'Les fichiers invités (≤ 10 Mo) restent locaux dans votre navigateur',
    footerExplore: 'Explorer',
    footerCreate: 'Créer',
    footerExports: 'Exports',
    footerAdminPreview: 'Aperçu Admin',
    footerTribute: 'Hommage à la visualisation ouverte · Georgia Tech OMS Analytics (2019–2022)',
  },
  es: {
    badgeFree: 'Estudio Libre',
    navShowcase: 'Galería',
    navTemplates: 'Plantillas',
    navCreate: 'Crear',
    langMenuLabel: 'Seleccionar idioma',
    heroBadge: 'Visualización destacada',
    heroWatchFull: 'Ver en pantalla completa',
    heroRemixData: 'Remezclar con tus datos',
    heroStatTemplates: '6 plantillas',
    heroStatPrivacy: 'Privacidad local',
    heroStatExport: 'Exportación gratis',
    galleryTitle: 'Galería seleccionada',
    gallerySubtitle: 'Explora visualizaciones en vivo o remezcla cualquier conjunto de datos en el Estudio.',
    catAll: 'Todas',
    catRaces: 'Carreras y tiempo',
    catLineBarPie: 'Líneas / Barras / Pastel',
    catMaps: 'Mapas',
    catRelationships: 'Relaciones',
    catHierarchies: 'Jerarquías',
    btnExplore: 'Explorar',
    btnRemix: 'Remezclar',
    footerTagline:
      'Una plataforma gratuita, ligera y abierta para contar historias con datos interactivos y animados, en homenaje al MS in Data Analytics de Georgia Tech (2019–2022).',
    footerPrivacyBadge: 'Los archivos invitados (≤ 10 MB) permanecen locales en tu navegador',
    footerExplore: 'Explorar',
    footerCreate: 'Crear',
    footerExports: 'Exportar',
    footerAdminPreview: 'Vista Admin',
    footerTribute: 'Homenaje a la visualización abierta · Georgia Tech OMS Analytics (2019–2022)',
  },
  de: {
    badgeFree: 'Freies Studio',
    navShowcase: 'Galerie',
    navTemplates: 'Vorlagen',
    navCreate: 'Erstellen',
    langMenuLabel: 'Sprache wählen',
    heroBadge: 'Ausgewählte Animation',
    heroWatchFull: 'Vollansicht öffnen',
    heroRemixData: 'Mit eigenen Daten remixen',
    heroStatTemplates: '6 Vorlagen',
    heroStatPrivacy: 'Lokaler Datenschutz',
    heroStatExport: 'Kostenloser Export',
    galleryTitle: 'Kuratierte Galerie',
    gallerySubtitle: 'Entdecke interaktive Grafiken oder remixe jeden Datensatz direkt im Studio.',
    catAll: 'Alle',
    catRaces: 'Rennen & Zeit',
    catLineBarPie: 'Linie / Balken / Kreis',
    catMaps: 'Karten',
    catRelationships: 'Beziehungen',
    catHierarchies: 'Hierarchien',
    btnExplore: 'Ansehen',
    btnRemix: 'Remixen',
    footerTagline:
      'Eine kostenlose, schlanke und offene Plattform für interaktives und animiertes Data Storytelling — als Hommage an das MS in Data Analytics an der Georgia Tech (2019–2022).',
    footerPrivacyBadge: 'Gastdateien (≤ 10 MB) bleiben lokal in Ihrem Browser',
    footerExplore: 'Entdecken',
    footerCreate: 'Erstellen',
    footerExports: 'Exporte',
    footerAdminPreview: 'Admin-Vorschau',
    footerTribute: 'Hommage an offene Datenvisualisierung · Georgia Tech OMS Analytics (2019–2022)',
  },
  ru: {
    badgeFree: 'Свободная студия',
    navShowcase: 'Галерея',
    navTemplates: 'Шаблоны',
    navCreate: 'Создать',
    langMenuLabel: 'Выбрать язык',
    heroBadge: 'Избранная анимация',
    heroWatchFull: 'Открыть полностью',
    heroRemixData: 'Открыть со своими данными',
    heroStatTemplates: '6 шаблонов',
    heroStatPrivacy: 'Локальная приватность',
    heroStatExport: 'Бесплатный экспорт',
    galleryTitle: 'Коллекция примеров',
    gallerySubtitle: 'Изучайте интерактивные графики или редактируйте любой набор данных в Студии.',
    catAll: 'Все',
    catRaces: 'Гонки и время',
    catLineBarPie: 'Линии / Столбцы / Круг',
    catMaps: 'Карты',
    catRelationships: 'Связи',
    catHierarchies: 'Иерархии',
    btnExplore: 'Открыть',
    btnRemix: 'Изменить',
    footerTagline:
      'Бесплатная, лёгкая и открытая платформа для интерактивной и анимированной визуализации данных — в честь обучения в Georgia Tech MS in Data Analytics (2019–2022).',
    footerPrivacyBadge: 'Файлы гостей (≤ 10 МБ) остаются локально в вашем браузере',
    footerExplore: 'Обзор',
    footerCreate: 'Создание',
    footerExports: 'Экспорт',
    footerAdminPreview: 'Обзор админа',
    footerTribute: 'Посвящение открытой визуализации данных · Georgia Tech OMS Analytics (2019–2022)',
  },
};
