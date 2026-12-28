# Changelog

All notable changes to MyWatchlist. Versions follow [semver](https://semver.org): 1.0.1 fixes, 1.1.0 new features, 2.0.0 big changes.

**🇬🇧 English** · Русский и українська ниже каждой версии

## [0.10.1] - 2026-12-28

- Search keeps working when Shikimori or Hikka is briefly busy: a failed source is retried, and results from the other one are shown.
- Anime posters use Shikimori's current images everywhere, also in place of those filled in by «Better anime posters»; a poster picked by hand is kept. The grid loads a lighter size.
- A short note can be written when adding a title and when editing an entry; it stands out on the title page.
- Seasons, films and OVAs of a title are ordered by release date.
- Every title shows its episode count; missing genres and release dates are fetched and saved by themselves when a title is opened.
- While the site is in use, the Google sign-in is renewed by itself on a click shortly before its hour runs out.
- Source links open the real Shikimori and Hikka pages.
- The test build under /dev/ has its own sheet, «Watch List (dev)», which can start as a copy of the main one.

**RU.** Поиск не ломается, если Shikimori или Hikka на секунду заняты: запрос повторяется, а результаты второго источника показываются. Постеры аниме везде актуальные с Shikimori, в том числе вместо подставленных «Улучшить постеры»; выбранный вручную постер сохраняется. В сетке облегчённый размер. При добавлении и редактировании можно написать короткую заметку для себя, она выделена на странице тайтла. Сезоны, фильмы и OVA идут по дате выхода. У каждого тайтла видно число серий, а недостающие жанры и дата выхода подтягиваются и сохраняются сами при открытии тайтла. Пока сайтом пользуются, вход Google продлевается сам по клику незадолго до конца часа. Ссылки ведут на настоящие страницы Shikimori и Hikka. У тестовой сборки /dev/ своя таблица «Watch List (dev)», её можно создать копией основной.

**UK.** Пошук не ламається, якщо Shikimori чи Hikka на секунду зайняті: запит повторюється, а результати другого джерела показуються. Постери аніме скрізь актуальні з Shikimori, зокрема замість підставлених «Покращити постери»; вибраний вручну постер зберігається. У сітці полегшений розмір. Під час додавання й редагування можна написати коротку нотатку для себе, вона виділена на сторінці тайтлу. Сезони, фільми й OVA йдуть за датою виходу. Кожен тайтл показує кількість серій, а відсутні жанри й дата виходу підтягуються й зберігаються самі під час відкриття тайтлу. Поки сайтом користуються, вхід Google подовжується сам за кліком незадовго до кінця години. Посилання ведуть на справжні сторінки Shikimori та Hikka. Тестова збірка /dev/ має власну таблицю «Watch List (dev)», її можна створити копією основної.

## [0.10.0] — 2026-12-28

Open to everyone.

- Privacy Policy and Terms of Use pages (English, Russian, Ukrainian), linked from the sign-in screen and Settings.
- Sign-in screen explains what the app does; each title links to its source (Shikimori, Hikka, TMDB).
- Version shown in Settings; test build at /dev/.

**RU.** Сайт открыт для всех: страницы «Политика конфиденциальности» и «Условия использования» на трёх языках, ссылки на них на экране входа и в настройках; экран входа объясняет, что умеет сайт; у каждого тайтла ссылка на источник; версия в настройках, тестовая сборка на /dev/.

**UK.** Сайт відкритий для всіх: сторінки «Політика конфіденційності» та «Умови використання» трьома мовами, посилання на них на екрані входу й у налаштуваннях; екран входу пояснює, що вміє сайт; у кожного тайтла посилання на джерело; версія в налаштуваннях, тестова збірка на /dev/.

## [0.9.0] — 2026-12-28

First numbered version (beta). Everything built so far:

- Sign in with Google; the list lives in a «Watch List» spreadsheet in your own Google Drive.
- Import from an Excel / CSV file on first start.
- Interface in English, Ukrainian and Russian; titles in Ukrainian, Russian or the original.
- Titles grouped into franchises: seasons, parts, films and OVAs on one title page with a switcher.
- Status, rating, notes, season / part / format editing; move an entry to another title.
- Search and add from Shikimori, Hikka and TMDB; several seasons at once (1-3, 1,3).
- «Data check» wizard: IDs, season linking, posters, genres, release dates, franchise merging.
- Large, sharp posters; change a poster by hand.
- Categories row, status tabs, sorting, page numbers, «+ Add» tile.
- Settings saved in the spreadsheet, so they follow you to every device; card size, width and titles per page are kept separately for phone and computer.
- Own address: watchlist.enogamma.space.
- Automated tests on every change.

**RU.** Первая версия с номером (бета): всё, что сделано до сих пор. Вход через Google и таблица на твоём Диске, импорт из файла, три языка, франшизы с переключателем сезонов, поиск и добавление из Shikimori, Hikka и TMDB, мастер «Проверка данных», чёткие постеры, категории, вкладки, страницы, настройки в таблице (размеры отдельно для телефона и компьютера), свой адрес, автотесты.

**UK.** Перша версія з номером (бета): усе, що зроблено досі. Вхід через Google і таблиця на твоєму Диску, імпорт із файлу, три мови, франшизи з перемикачем сезонів, пошук і додавання з Shikimori, Hikka та TMDB, майстер «Перевірка даних», чіткі постери, категорії, вкладки, сторінки, налаштування в таблиці (розміри окремо для телефона й комп’ютера), власна адреса, автотести.

[0.10.1]: https://github.com/EvgeniyBoom/MyWatchlist/compare/v0.10.0...v0.10.1
[0.10.0]: https://github.com/EvgeniyBoom/MyWatchlist/releases/tag/v0.10.0
[0.9.0]: https://github.com/EvgeniyBoom/MyWatchlist/releases/tag/v0.9.0
