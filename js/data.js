/**
 * КОНТЕНТ САЙТА. Правишь только этот файл — вёрстку трогать не нужно.
 *
 * КАК ДОБАВИТЬ РАБОТУ
 *   1. Положи фото в папку  assets/works/  (латиница, без пробелов: project-01.jpg)
 *   2. Скопируй шаблон ниже в массив works и заполни поля
 *   3. Сохрани файл и обнови страницу
 *
 *   {
 *     title: 'Название проекта',
 *     category: 'Веб-разработка',            // любая подпись: UI/UX-дизайн, Презентация...
 *     description: 'Одна-две строки о задаче и результате.',
 *     image: 'project-01.jpg',               // имя файла из assets/works/ (пусто = заглушка)
 *     video: 'project-01.mp4',               // необязательно: короткое видео-превью из assets/works/
 *     url: 'https://example.com',            // ссылка на проект (пусто = «Ссылка появится позже»)
 *     demo: false,                           // true показывает пометку «Демо»
 *   },
 *
 * Порядок на сайте = порядок в списке (новые работы удобно добавлять в начало).
 * Для каждой работы в 3D-сцене появляется свой кристалл автоматически.
 * Фото: лучше 4:3, около 1600×1200, формат jpg или webp, до ~300 КБ.
 * Видео-превью: mp4 (H.264) без звука, 5–15 секунд, ширина 960–1280 px, до ~3 МБ.
 *   Оно играет без звука в цикле, пока карточка на экране; фото в image служит заставкой.
 *
 * Услуги (services) и этапы (process) устроены так же: одна запись = одна строка/колонка.
 * Цена услуги: price: 'От 5 000 ₽' или 'По запросу'.
 */
window.TSUKUYOMI_DATA = {
  telegram: 'https://t.me/tsukuyomidesign',

  works: [
    {
      title: 'Coffeestar',
      category: 'Лендинг',
      description: 'Лендинг кофейни и обжарки: 3D-стаканчик, история кофе, меню и корзина.',
      image: 'project-01.jpg',
      video: '',
      url: 'https://tsukuyomidesign.github.io/coffestar/',
      demo: false,
    },
    {
      title: 'RedEye',
      category: 'UI/UX-дизайн',
      description: 'Анимация глаза.',
      url: 'https://tsukuyomidesign.github.io/red-eye/',
      image: 'project-03.jpg',
      demo: false,
    },
    {
      title: 'APEX',
      category: 'Интернет-магазин',
      description: 'Веб-магазин по продаже техники Apple.',
      url: 'https://tsukuyomidesign.github.io/APEX/',
      image: 'project-02.jpg',
      demo: false,
    },
    {
      title: 'LITENERGY',
      category: 'Лендинг',
      description: 'Лендинг бренда LitEnergy.',
      image: 'project-04.jpg',
      video: '',
      url: 'https://tsukuyomidesign.github.io/LITENERGY/',
      demo: false,
    },
    {
      title: 'Pringles',
      category: 'Лендинг',
      description: 'Космический лендинг: при выборе вкуса пользователь перемещается на планету в цветах соответствующей пачки.',
      image: 'project-05.jpg',
      video: '',
      url: 'https://tsukuyomidesign.github.io/pringles/',
      demo: false,
    },
     {
     title: 'NEXUS',
     category: 'Веб-разработка',
     description: 'Сайт нового поколения, первая разработка TSUKUYOMI LAB.',
     image: 'project-06.jpg',
     video: '',
     url: 'https://tsukuyomidesign.github.io/NEXUS/',
     demo: false,
   },
  {
 *     title: 'TORNADO',
 *     category: 'Веб-разработка',           
 *     description: 'Одна-две строки о задаче и результате.',
 *     image: 'project-07.jpg',               
 *     video: '',              
 *     url: 'https://tsukuyomidesign.github.io/TORNADO/',            
 *     demo: false,               
 *   },
  ], 
  services: [
    { title: 'Разработка сайтов', description: 'Сайт под задачу: от структуры и дизайна до запуска.', price: 'По запросу' },
    { title: 'Лендинги', description: 'Одна страница, которая объясняет и ведёт к действию.', price: 'По запросу' },
    { title: 'Интернет-магазины', description: 'Каталог, корзина и оформление заказа.', price: 'По запросу' },
    { title: 'UI/UX-дизайн', description: 'Интерфейсы и прототипы: логика, сетка, детали.', price: 'По запросу' },
    { title: 'Оформление социальных сетей', description: 'Аватары, баннеры и обложки в едином стиле.', price: 'По запросу' },
    { title: 'Презентации', description: 'Слайды, которые удобно показывать и читать.', price: 'По запросу' },
    { title: 'Индивидуальные digital-проекты', description: 'Нестандартная задача: обсудим и найдём формат.', price: 'По запросу' },
  ],

  process: [
    { title: 'Обсуждение', text: 'Разбираем задачу, цели и сроки.' },
    { title: 'Концепция', text: 'Предлагаю визуальное направление и структуру.' },
    { title: 'Разработка', text: 'Делаю дизайн и вёрстку, показываю промежуточные результаты.' },
    { title: 'Результат', text: 'Передаю готовый проект и все файлы.' },
  ],
};
