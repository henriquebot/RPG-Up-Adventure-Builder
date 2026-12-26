# Além da Fronteira

Aventura independente em português para Foundry VTT 14 e D&D 5e (2024). Cinco personagens de 3º nível investigam uma série de crises de cegueira em Cormyr. O percurso de Thunderstone a Hultail termina com uma escolha que pode abrir uma campanha.

## Instalação

No Foundry, abra **Módulos adicionais → Instalar módulo**, cole o endereço do manifesto e instale. Ative o módulo em um mundo com dnd5e 6.1.0 ou posterior compatível com V14.

`https://raw.githubusercontent.com/henriquebot/RPG-Up-Alem-da-Fronteira/main/module.json`

Em **Compêndios**, abra **Além da Fronteira — Capítulos** e comece pelo guia de mesa no capítulo 01. Para entregar uma pista, importe apenas o documento desejado de **Além da Fronteira — Pistas** para os diários do mundo e compartilhe a cópia. Mantenha o compêndio do mestre restrito. Os links internos apontam para o módulo ativo.

## Conteúdo desta versão

- Cinco capítulos, com 19 páginas para o mestre, indicações de narração, regras de cena, caminhos alternativos e consequências.
- Quatro diários independentes para os jogadores. O documento sobre a flecha usa um título neutro para preservar a investigação.
- [Preparação, encontros e mapas em ordem de uso](PREPARACAO.md). Contém revelações da história.

Planeje duas sessões de 90–105 minutos. Lutas opcionais podem estender a duração. Os dois compêndios são nativos e já estão compilados. Não há importador nem scripts executados no mundo. Esta versão editorial requer que o mestre prepare os mapas e atores. Não inclui fichas, cenas configuradas, imagens, sons, vídeos ou automações.

## Desenvolvimento

Com Node.js 22 ou 24, execute `npm ci`, edite os arquivos em `src/`, rode `npm run build` e depois `npm test`. O teste abre cópias dos dois bancos com a CLI do Foundry, extrai os diários e os compara com a fonte. A validação em um mundo Foundry V14 ainda está pendente.

Cada título de nível 1 gera um diário. Cada título de nível 2 gera uma página. Preserve a ordem dos documentos para manter os IDs. No guia, use [[1]] a [[5]] para capítulos e [[d]], [[f]], [[p]], [[c]] para as pistas na ordem do arquivo. Ao mudar um título de capítulo, atualize também `lang/pt-BR.json`. Publique os fontes junto dos bancos recompilados.

Projeto RPG Up · aventura de fã em cenário de Forgotten Realms. Os nomes de produtos externos indicam referências para preparação.
