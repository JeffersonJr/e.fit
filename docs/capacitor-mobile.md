# Empacotamento Mobile com Capacitor (Android e iOS) — e.fit

Este projeto já inclui o arquivo [capacitor.config.ts](../capacitor.config.ts) configurado com:

- `appId`: `com.evolves.efit`
- `appName`: `e.fit`
- `webDir`: `dist`

## 1. Instalar dependências do Capacitor

No diretório raiz do projeto, instale o core, a CLI e as plataformas desejadas:

```bash
npm install @capacitor/core
npm install -D @capacitor/cli
npm install @capacitor/android @capacitor/ios
```

## 2. Gerar os projetos nativos (primeira vez)

Primeiro gere o build web de produção e depois adicione Android e/ou iOS:

```bash
npm run build
npx cap add android
npx cap add ios
```

## 3. Sincronizar alterações web para os apps nativos

Sempre que editar código React/Vite ou variáveis de ambiente:

```bash
npm run cap:sync
```

*(Esse script executa `npm run build && npx cap sync`.)*

## 4. Abrir no Android Studio e no Xcode

- **Android Studio** (requer Android SDK configurado):
  ```bash
  npm run cap:android
  ```
- **Xcode** (no macOS com Xcode e CocoaPods instalados):
  ```bash
  npm run cap:ios
  ```

## 5. Checklist rápido antes de publicar

1. Preencher `.env` (ou variáveis da Vercel) com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (ou `EFIT_PUBLIC_SUPABASE_URL` / `EFIT_PUBLIC_SUPABASE_ANON_KEY`).
2. Confirmar que `supabase/schema.sql` foi executado no projeto Supabase com RLS ativo.
3. Configurar os ícones/splash definitivos nos projetos `android/` e `ios/` a partir de `public/icons/icon-512.png`.
