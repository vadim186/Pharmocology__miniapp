// Настройки Supabase (замените на свои после создания проекта)
// 1. Зарегистрируйтесь на https://supabase.com
// 2. Создайте проект
// 3. Создайте таблицу "leaderboard" с колонками:
//    - id (uuid, primary key, default gen_random_uuid())
//    - name (text)
//    - score (int)
//    - difficulty (text)
//    - created_at (timestamptz, default now())
//    - show (boolean, default true)
// 4. Включите Row Level Security и добавьте политики на чтение/запись
// 5. Скопируйте URL и anon key сюда:

const SUPABASE_URL = 'https://ogoayhyikwjthremlphx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_QrFN0kR3sPwKSIkn0Zx6RA_JrzBBlNr';

const USE_SERVER_LEADERBOARD = SUPABASE_URL && SUPABASE_ANON_KEY;

let supabase = null;
if (USE_SERVER_LEADERBOARD) {
  // Подключаем клиент Supabase через CDN
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  script.onload = () => {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  };
  document.head.appendChild(script);
}
