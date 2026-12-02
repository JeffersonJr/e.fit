# Preparação PWA e Capacitor — e.fit

O e.fit já está configurado para web e para gerar os projetos nativos com Capacitor 9. A configuração está em [capacitor.config.ts](../capacitor.config.ts):

- `appId`: `com.evolves.efit`
- `appName`: `e.fit`
- `webDir`: `dist`

O manifest e os ícones da marca ficam em `public/manifest.webmanifest` e `public/icons/`. Os ícones usam o hexágono com gradiente verde, menta e azul; há versões PNG 192×192 e 512×512 e SVGs para uso normal e maskable.

## Build web e PWA

```bash
npm install
npm run build
npm run preview
```

Publique a pasta `dist` na Vercel. Configure as variáveis do Supabase no ambiente de produção e mantenha o fallback de SPA para que rotas como `/diet`, `/about` e `/contact` abram diretamente.

## Android e iOS

Requisitos: Node.js compatível com Capacitor 9, Android Studio e Android SDK para Android; macOS e Xcode para iOS. O Gradle do projeto usa JDK 25 para o processo de build e os plugins Capacitor precisam de uma toolchain JDK 21 para compilar. O resolver Foojay está configurado em `android/settings.gradle` para baixar automaticamente essa toolchain de compilação quando necessário.

### Configurar Java 21 no Android Studio

Se o Gradle informar `Cannot find a Java installation ... languageVersion=21`, confirme que o resolver Foojay em `android/settings.gradle` está presente e que há acesso à internet para o primeiro download. Se aparecer erro de `Gradle Daemon JVM criteria`, selecione o JDK 25 do Android Studio, pois essa é a versão indicada em `android/gradle/gradle-daemon-jvm.properties`.

1. Abra **Android Studio → Settings/Preferences → Build, Execution, Deployment → Build Tools → Gradle**.
2. Em **Gradle JDK**, selecione o JDK 25 incluído no Android Studio (**Embedded JDK / jbr-25**) ou outra instalação JDK 25.
3. Reabra/sincronize o projeto. Na primeira compilação, aguarde o Gradle baixar o JDK 21 para os plugins Capacitor e rode `:app:assembleDebug` novamente.

Para builds pelo Terminal, configure o ambiente do shell para apontar ao JDK 25 que executa o Gradle. Se o Android Studio estiver no local padrão, seu JBR pode ser usado assim:

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
cd android && ./gradlew -version && ./gradlew :app:assembleDebug
```

Confirme que `java -version` e `./gradlew -version` mostram Java 25. O JDK 21 de compilação será obtido pelo resolver Foojay na primeira execução; isso requer conexão de rede. O caminho do Android Studio muda conforme a instalação. Não fixe o caminho local de uma máquina em `android/gradle.properties` compartilhado pelo projeto.

Gere os projetos nativos uma vez:

```bash
npm run cap:add:android
npm run cap:add:ios
```

Depois de qualquer mudança web, sincronize o build:

```bash
npm run cap:sync
```

Abra o projeto desejado:

```bash
npm run cap:android
npm run cap:ios
```

Os scripts também podem ser executados separadamente; não é necessário gerar uma plataforma que não será empacotada. Use `public/icons/icon-512.png` como base para os assets de launcher/splash nativos e revise nomes, permissões e identificadores antes de distribuir.

## Checklist antes de publicar

1. Definir `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (ou as equivalentes `EFIT_PUBLIC_SUPABASE_URL` e `EFIT_PUBLIC_SUPABASE_ANON_KEY`).
2. Aplicar `supabase/schema.sql` e confirmar as políticas RLS no projeto Supabase.
3. Validar navegação direta, instalação PWA, ícones e canais de contato no domínio de produção.
4. Executar `npm run cap:sync` e revisar os projetos Android/iOS em Android Studio e Xcode antes de gerar os pacotes finais.
