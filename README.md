# Мои часы — трекер рабочего времени (PWA)

## 1. Публикация на GitHub Pages
1. На github.com: **New repository** → имя, например `hours` → **Public** → Create.
2. **Add file → Upload files** → перетащите все файлы из папки `hours` (не саму папку и не zip) → **Commit changes**.
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main`, папка `/ (root)` → Save.
4. Через 1–2 минуты появится адрес вида `https://ВАШ-ЛОГИН.github.io/hours/`.

## 2. Синхронизация телефона и компьютера (бесплатно, Firebase)
GitHub Pages хранит только само приложение, а не ваши данные. Для данных нужна база.
1. https://console.firebase.google.com → **Create project** (Google Analytics не нужен).
2. **Authentication → Get started → Email/Password** → включить → Save.
3. **Firestore Database → Create database** → регион в Европе → Production mode.
4. Вкладка **Rules**: замените всё на текст ниже → **Publish**.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

5. **Project settings** (шестерёнка) → *Your apps* → значок `</>` → зарегистрируйте приложение. Скопируйте объект `firebaseConfig`.
6. На GitHub откройте `config.js` → карандаш → замените `null` на этот объект:

```js
export const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  appId: "..."
};
```

7. Откройте приложение, нажмите **Создать аккаунт**. На втором устройстве нажмите **Войти**.
8. После этого в Firebase: **Authentication → Settings → User actions** → выключите *Enable create (sign-up)*, чтобы никто другой не регистрировался.

`apiKey` из этого блока может лежать в открытом репозитории: доступ к данным защищают вход и правила выше.

## 3. Установка на телефон
- **iPhone:** открыть адрес в Safari → «Поделиться» → «На экран “Домой”».
- **Android:** открыть в Chrome → меню ⋮ → «Установить приложение».

На компьютере просто открывайте тот же адрес.

## Как считается
- Неделя: суббота – пятница (выходные входят в следующую рабочую неделю).
- Ожидаемая выплата: все ещё не оплаченные часы × ставка.
- Когда пришли деньги: **Деньги** → нужный месяц → «Деньги получены».
