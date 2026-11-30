# Saldo Mais — Frontend

Aplicação React 19 + TypeScript + Vite para gestão financeira pessoal.

## Requisitos e execução

- Node.js 20.19+.
- Instale dependências com `npm install`.
- Configure `.env` com `VITE_API_URL=http://localhost:8080` (ou URL pública da API).
- Execute `npm run dev`.
- Valide com `npx tsc -b`, `npm run lint` e `npm run build`.

## Integração com API

O frontend utiliza o backend Spring Boot do projeto Saldo Mais. O endereço da API é configurado em `VITE_API_URL`; na ausência da variável, usa `http://localhost:8080`.

- Cadastro e login são realizados pela API.
- O login recebe um JWT e o cliente HTTP envia automaticamente `Authorization: Bearer <token>`.
- A opção “lembrar-me” define se o token fica em `localStorage` (persistente) ou `sessionStorage` (sessão atual).
- Ao encerrar a sessão, o token é removido.
- Os endpoints financeiros exigem token válido e o backend valida que os IDs correspondam ao usuário autenticado.
- O modo convidado continua local, sem autenticação no backend.

## Importação CSV

A importação aceita CSV delimitado por ponto e vírgula ou vírgula, campos entre aspas, delimitadores dentro de campos, aspas escapadas (`""`) e quebras de linha dentro de campos. O formato do modelo é:

```csv
data;descricao;valor;estabelecimento
05/11/2026;Supermercado;-186,40;Pão de Açúcar
05/11/2026;Salário;5200,00;Empresa
```

Valores negativos são despesas; valores positivos são receitas.

## Recorrência

Transações recorrentes enviam a periodicidade semanal, mensal ou anual ao backend. A coluna correspondente deve existir no banco; aplique a migração incremental `database/migrations/V2__recorrencia_e_grupo_bem.sql` do repositório backend antes de habilitar esse recurso em produção.

## Estrutura

- `src/componentes`: componentes e modais.
- `src/contexto`: estado compartilhado.
- `src/dados`: dados e categorias.
- `src/paginas`: telas.
- `src/servicos`: autenticação e integração HTTP.
- `src/tipos`: tipos TypeScript.
- `src/utilitarios`: cálculos, datas, exportação e relatórios.
