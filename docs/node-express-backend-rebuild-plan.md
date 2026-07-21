# Plano de recriação do backend em Node.js + Express

Este documento resume o que precisa ser recriado para portar o backend atual do projeto para Node.js + Express, preservando as funcionalidades principais: autenticação com Supabase, chat com streaming SSE, recuperação híbrida de documentos SEC, grounding/validação de citações e ingestão de documentos.

## 1. Visão geral do backend atual

O backend atual é um serviço Python/FastAPI com estas responsabilidades principais:

- Expor APIs para autenticação e chat
- Integrar com Supabase Auth e Supabase Postgres
- Armazenar threads, mensagens e citações de chat
- Fazer busca híbrida sobre documentos SEC com:
  - embeddings OpenAI
  - busca full-text em Postgres
  - fusão de ranking (RRF)
- Executar um agente de resposta grounded (LLM + ferramentas de leitura/busca)
- Validar se as citações são realmente suportadas pelo texto recuperado
- Gerar respostas em streaming SSE para o frontend
- Ingerir documentos em lotes, chunkar, embeddar e persistir no banco

## 2. O que precisa existir no novo backend

### Funcionalidades mínimas para reproduzir o comportamento atual

1. Servidor Express com rotas para:
   - health check
   - perfil do usuário
   - threads de chat
   - mensagens de uma thread
   - contexto de citações
   - streaming de resposta

2. Autenticação com Supabase JWT
   - validar bearer token
   - obter usuário autenticado
   - proteger rotas

3. Persistência de chat
   - criar/ler/excluir threads
   - salvar mensagens e citações
   - manter title da thread

4. Busca e recuperação sobre documentos
   - embeddings de consulta
   - busca semântica e full-text
   - fusão de resultados
   - retorno de trechos com contexto

5. Agente de resposta grounded
   - usar OpenAI para responder com citações
   - usar ferramentas internas para ler chunks e buscar documentos
   - validar grounding antes de finalizar

6. Streaming SSE
   - status de pipeline
   - texto incremental
   - citações
   - fim da resposta

7. Ingestão de dados
   - chunkar documentos SEC
   - gerar embeddings
   - salvar chunks, tables e metadados

## 3. Mapeamento do backend atual para Node.js/Express

### Estrutura atual (Python/FastAPI)

- app/main.py
- app/api/auth.py
- app/api/chat.py
- app/auth/dependencies.py
- app/chat/orchestrator.py
- app/chat/streaming.py
- app/chat/messages.py
- app/assistant/agent.py
- app/assistant/tools.py
- app/assistant/deps.py
- app/assistant/outputs.py
- app/assistant/status.py
- app/retrieval/*
- app/grounding/validator.py
- app/database/*
- ingest/*

### Estrutura recomendada em Node/Express

```text
backend-node/
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── config/
│   ├── routes/
│   │   ├── auth.ts
│   │   └── chat.ts
│   ├── middleware/
│   │   └── auth.ts
│   ├── services/
│   │   ├── chat/
│   │   ├── assistant/
│   │   ├── retrieval/
│   │   └── grounding/
│   ├── repositories/
│   ├── db/
│   │   ├── schema.ts
│   │   └── client.ts
│   ├── integrations/
│   │   ├── supabase.ts
│   │   └── openai.ts
│   ├── types/
│   └── utils/
├── scripts/
│   └── ingest/
├── tests/
├── prisma/ or drizzle/
├── package.json
└── tsconfig.json
```

## 4. Componentes que precisam ser reimplementados

### 4.1 Configuração e ambiente

O backend atual usa um único módulo de settings com variáveis de ambiente centralizadas.

No Node/Express, isso deve virar algo como:

- src/config/env.ts
- validação com zod
- leitura de variáveis em um único ponto

Variáveis obrigatórias:

- SUPABASE_URL
- SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY
- DATABASE_URL
- OPENAI_API_KEY
- OPENAI_EMBEDDING_MODEL
- OPENAI_EMBEDDING_DIMENSIONS
- OPENAI_CHAT_MODEL
- OPENAI_GROUNDING_MODEL
- OPENAI_AGENT_REQUEST_LIMIT
- ALLOWED_ORIGINS

### 4.2 Autenticação

O fluxo atual é:

- receber token Bearer
- validar no Supabase Auth
- retornar objeto com id e email do usuário

No Node/Express, implemente:

- middleware de autenticação
- utilitário para extrair token Bearer
- chamada ao Supabase Auth via SDK
- erro 401 para token inválido

### 4.3 Rotas da API

Recrie estas rotas:

- GET /health
- GET /me
- GET /chat/threads
- POST /chat/threads
- GET /chat/threads/:threadId/messages
- GET /chat/citations/:chunkId/context
- DELETE /chat/threads/:threadId
- POST /chat/stream

A rota de stream deve responder com SSE e manter o mesmo contrato de eventos do frontend atual.

## 5. Modelo de dados e banco

O backend atual depende de tabelas e relações bem definidas. O novo backend precisa reproduzir isso no Postgres/Supabase.

### Tabelas principais

- users
  - id
  - email
  - display_name

- chat_threads
  - id
  - user_id
  - title
  - created_at
  - updated_at

- chat_messages
  - id
  - thread_id
  - role
  - content
  - parts
  - sequence
  - created_at

- message_citations
  - id
  - message_id
  - chunk_id
  - citation_index
  - excerpt
  - ticker
  - company_name
  - form
  - filing_date
  - page
  - section

- source_documents
  - id
  - ticker
  - cik
  - company_name
  - form
  - filing_date
  - report_date
  - fiscal_year
  - accession_number
  - primary_document
  - source_url
  - markdown_content
  - ingested_at

- document_chunks
  - id
  - document_id
  - chunk_index
  - page
  - section
  - text
  - embedding
  - token_count
  - chunk_metadata
  - created_at

- document_tables
  - id
  - document_id
  - table_index
  - title
  - units
  - markdown
  - table_data
  - source_html_hash
  - created_at

### Recomendação de ORM / query layer

Você tem duas opções boas:

- Prisma: mais rápido para implementar CRUD e validação de schema
- Drizzle ORM: melhor se você quiser ficar perto do SQL e do pgvector

Para manter fidelidade com o backend atual, eu recomendo:

- Drizzle + pg para controle fino sobre consultas SQL
- pgvector extension no Postgres/Supabase
- SQL bruto para as consultas de busca híbrida

## 6. Fluxo de chat a ser reproduzido

### Fluxo atual

1. O frontend envia uma lista de mensagens e um threadId
2. O backend extrai a última mensagem do usuário
3. O backend instancia um retriever
4. O backend roda o agente de resposta grounded
5. O backend valida as citações
6. O backend gera resposta em SSE
7. O backend persiste mensagens + citações

### Equivalente em Node/Express

- route: POST /chat/stream
- service: ChatOrchestrator
- steps:
  - validar request body
  - validar acesso à thread
  - criar usuário client do Supabase com token do usuário
  - chamar retriever
  - chamar agente
  - validar grounding
  - escrever resposta em stream
  - salvar resultado no banco

## 7. Busca híbrida e recuperação

O backend atual faz uma busca híbrida com três etapas principais:

1. embedding da query com OpenAI
2. busca semântica via pgvector
3. busca full-text via Postgres
4. fusão RRF dos dois resultados
5. recuperação de chunks vizinhos

### O que implementar no Node

- service RetrievalService
- service EmbeddingService
- service KeywordExtractionService
- service FusionService
- repository para consultar document_chunks e source_documents

### Regras importantes a preservar

- filtros por ticker, form e fiscal_years
- include_neighbors para contexto adicional
- ranking com fusão de resultados
- limite de resultados configurável

## 8. Agente e grounding

O backend atual usa um agente estruturado com:

- tools para buscar filings
- tools para ler chunks e chunks vizinhos
- output estruturado com answer + citations + insufficient_evidence

### No Node, você precisará reconstruir:

- AgentService
- ToolRegistry
- GroundingValidatorService
- prompt/instructions em arquivo separado ou embedado

### Regras de grounding a preservar

- respostas devem ter citações bem formadas
- cada citação precisa corresponder a um chunk recuperado
- citações não referenciadas devem ser removidas
- respostas sem evidência suficiente devem ser marcadas apropriadamente

## 9. Streaming SSE

O backend atual envia eventos em formato SSE com tipos como:

- status updates
- text-start / text-delta / text-end
- citations
- error
- finish

### No Node/Express, implemente:

- resposta com Content-Type: text/event-stream
- helper para serializar eventos JSON
- fluxo de escrita incremental

## 10. Ingestão de documentos

O backend atual possui um pipeline de ingestão separado em backend/ingest.

### O que precisa ser recriado

- leitura de HTML SEC
- chunking do conteúdo
- extração de tabelas
- geração de embeddings
- persistência em source_documents, document_chunks e document_tables

### Recomendação

Crie uma pasta de scripts separada:

- scripts/ingest/chunk-and-embed.ts
- scripts/ingest/load-source-documents.ts

## 11. Dependências recomendadas

### Core

- express
- cors
- helmet
- dotenv ou env-safe
- zod
- pino / pino-pretty

### TypeScript

- typescript
- tsx
- @types/express
- ts-node-dev (opcional)

### Banco e Supabase

- pg
- drizzle-orm ou prisma
- @supabase/supabase-js

### OpenAI

- openai

### Testes

- vitest ou jest
- supertest

## 12. Ordem recomendada de implementação

### Fase 1 — MVP rápido

1. Criar projeto Node/Express + TypeScript
2. Configurar env e logger
3. Configurar CORS e health check
4. Implementar autenticação com Supabase JWT
5. Criar rotas básicas de chat e threads
6. Implementar persistência simples de threads e mensagens
7. Implementar stream básico de resposta

### Fase 2 — Regras de negócio centrais

8. Implementar recuperação híbrida
9. Implementar agente grounded
10. Implementar validação de citações
11. Implementar contexto de citações

### Fase 3 — Ingestão e qualidade

12. Recriar pipeline de ingestão
13. Adicionar testes unitários e de integração
14. Ajustar performance e observabilidade
15. Deploy e validação end-to-end

## 13. Checklist prático de migração

- [ ] Criar projeto Node/Express com TypeScript
- [ ] Definir estrutura de pastas e convenções
- [ ] Migrar configurações de ambiente para um único módulo
- [ ] Recriar autenticação Supabase
- [ ] Criar migrações/Schema do banco
- [ ] Implementar rotas de chat e thread
- [ ] Implementar camada de persistência para mensagens e citações
- [ ] Recriar retrieval híbrido com embeddings e full-text
- [ ] Implementar agente de resposta grounded
- [ ] Implementar validação de grounding
- [ ] Recriar streaming SSE
- [ ] Recriar pipeline de ingestão de documentos
- [ ] Adicionar testes
- [ ] Ajustar deploy em ambiente de produção

## 14. Pontos de risco e decisões importantes

### Risco 1 — diferença de modelo de execução

O backend atual usa FastAPI async e Pydantic. No Node, você precisa organizar bem os fluxos assíncronos e o streaming para não bloquear a execução.

### Risco 2 — compatibilidade de contratos do frontend

O frontend espera um formato específico de mensagens e eventos SSE. Reproduzir isso fielmente evita retrabalho.

### Risco 3 — trazer a lógica de grounding inteira

Essa é a parte mais sensível do produto. Não simplifique demais; o grounding é o que diferencia o sistema de um simples chatbot.

### Risco 4 — performance do retrieval

A busca híbrida precisa ser bem arquitetada para não degradar a experiência do usuário.

## 15. Recomendação final

Se o objetivo for recriar a funcionalidade completa sem perder a qualidade do backend atual, o melhor caminho é:

- usar TypeScript + Express
- usar Supabase para auth e banco
- usar Postgres com pgvector
- usar OpenAI SDK para embeddings e LLM
- usar Drizzle ou Prisma para persistência
- manter o fluxo de chat, grounding e SSE o mais fiel possível ao backend atual

Se quiser avançar para a próxima etapa, o próximo passo ideal é transformar este plano em uma estrutura inicial de projeto com:

- package.json
- tsconfig.json
- src/app.ts
- rotas auth/chat
- configuração de ambiente
- primeiro scaffold de banco e autenticação
