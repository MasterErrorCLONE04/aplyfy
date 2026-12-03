PLATAFORMA DE MICROTIENDAS
GENERADAS CON IA

Documento de concepto y stack tecnológico · MVP

1. Resumen de la idea

Construir un SaaS que permita a una persona crear una página de venta para un producto a partir de una URL de AliExpress, Temu, SHEIN o Mercado Libre. Un conjunto de agentes de IA investiga la información disponible del producto y genera una página comercial lista para editar y publicar dentro de la plataforma.

La página queda vinculada a la cuenta del vendedor y se publica bajo una URL de nuestra plataforma (por ejemplo, tusitio.com/tienda/mi-tienda/producto). El vendedor comercializa el producto directamente a sus propios clientes; la plataforma no redirige necesariamente al marketplace original.

2. Problema y propuesta de valor

Problema: crear una página de producto profesional requiere tiempo, conocimientos de diseño, redacción, hosting y configuración de ventas.

Propuesta de valor: convertir una URL de producto en una microtienda publicable en pocos minutos, con contenido asistido por IA, alojamiento integrado y herramientas básicas para recibir pedidos y pagos.

3. Flujo principal del usuario

El vendedor crea una cuenta e ingresa al dashboard.

Pega la URL del producto de AliExpress, Temu, SHEIN o Mercado Libre.

El sistema intenta extraer título, imágenes, precio de referencia, variantes, características, puntuación y reseñas disponibles.

Los agentes analizan el producto y generan textos comerciales, beneficios, preguntas frecuentes y estructura de página.

El vendedor revisa y edita la página, define su precio de venta y datos de entrega.

Publica la página en una URL asociada a su cuenta.

El comprador realiza un pedido y paga por un flujo de WhatsApp o Mercado Pago.

El vendedor administra el pedido y coordina la adquisición y entrega del producto.

4. Funcionalidades del MVP

Cuentas y tiendas: Registro, inicio de sesión, perfil de vendedor y una o varias tiendas según el plan.

Importación de producto: Ingreso de URL, detección de marketplace y extracción de datos disponibles.

Extracción con fallback: API o fuente autorizada cuando exista; extracción HTML; navegador automatizado con Playwright; entrada manual como recuperación.

Generación con IA: Análisis de características, público objetivo, beneficios, objeciones, copy de venta y contenido de secciones.

Editor visual: Edición por bloques: título, galería, beneficios, especificaciones, reseñas permitidas, FAQ, precio y CTA.

Publicación: Páginas públicas renderizadas por un motor común, con slug y estado borrador/publicado.

Pedidos: Registro básico de pedidos, datos de contacto, estado y referencia de pago.

WhatsApp: CTA de contacto o pedido que abre una conversación con mensaje prellenado.

Mercado Pago: MVP inicial mediante links de pago del vendedor; integración marketplace OAuth/Split sujeta a aprobación y requisitos de Mercado Pago.

Analítica básica: Visitas, clics en CTA y pedidos registrados, con métricas iniciales.

5. Stack tecnológico recomendado

Frontend y páginas públicas

Next.js (App Router), React, TypeScript

UI y estilos

Tailwind CSS + shadcn/ui

Editor visual

Editor propio basado en bloques; React Flow opcional para visualizar el pipeline de agentes

Backend API

Python + FastAPI

Agentes y orquestación

Python; pipeline controlado de agentes con tareas especializadas (extractor, investigador, analista, copywriter, diseñador y validador)

Tareas asíncronas

Celery o Dramatiq + Redis

Base de datos

Supabase PostgreSQL en producción; PostgreSQL local opcional en Docker

Autenticación

Supabase Auth o autenticación propia con JWT; elegir una sola estrategia en implementación

Archivos e imágenes

Supabase Storage o almacenamiento compatible con S3

Extracción web

HTTPX + BeautifulSoup/lxml; Playwright como fallback para páginas dinámicas

Pagos

Mercado Pago: Payment Links inicialmente; OAuth + Split de Pagos para marketplace, tras validar elegibilidad y aprobación

Mensajería

Enlace wa.me para MVP; integración WhatsApp Business API en una fase posterior si se necesita automatización

Contenedores

Docker + Docker Compose

Testing

Pytest para FastAPI/workers; Playwright para pruebas end-to-end del frontend

Observabilidad

Logging estructurado y seguimiento de jobs; incorporar Sentry/monitorización en despliegue

6. Arquitectura lógica

El frontend Next.js consume la API FastAPI. La API valida solicitudes y crea jobs en Redis. Los workers procesan extracción y generación con IA, guardan resultados en PostgreSQL/Storage y actualizan el estado del job. El motor de páginas públicas consulta las páginas publicadas y las renderiza dinámicamente según el slug o subdominio.

Componentes iniciales:

frontend: dashboard, editor y storefront público

api: usuarios, tiendas, productos, páginas, pedidos y pagos

worker: extracción, investigación, generación y validación

redis: cola de trabajos y caché

postgres: datos relacionales

browser: entorno Playwright aislado para extracción

storage: imágenes y recursos autorizados

7. Docker y entorno de desarrollo

Docker será parte del proyecto desde el inicio. Docker Compose levantará los servicios necesarios para desarrollo local, con configuración reproducible para Windows + WSL2 y Linux.

Servicios previstos en docker-compose:

frontend (Next.js)

api (FastAPI)

worker (procesamiento asíncrono)

redis

postgres (opcional si se usa Supabase remoto)

browser/Playwright (worker o imagen dedicada)

Se incluirán Dockerfiles separados, .env.example, volúmenes para desarrollo, healthchecks, red interna y comandos documentados para levantar, detener y reconstruir el entorno. Los secretos reales no se versionarán.

8. Modelo de URL y multi-tenant

MVP: URL con slug, por ejemplo tusitio.com/tienda/slug-tienda/producto-slug. Todas las páginas se almacenan como datos y se renderizan mediante una aplicación común; no se crea un proyecto frontend independiente por vendedor.

Fase posterior: subdominios (slug.tusitio.com) y dominios personalizados. Cada recurso debe pertenecer a un usuario/tienda y protegerse con autorización y políticas RLS cuando aplique.

9. Modelo de datos inicial

users / profiles

stores

products

product_sources (URL y marketplace de origen)

product_reviews (solo contenido permitido y su fuente)

landing_pages

page_sections

assets

orders

payments

agent_jobs

store_integrations (OAuth y estado de conexión)

10. Consideraciones y límites

La disponibilidad de datos y reseñas varía por marketplace, país, sesión y cambios en sus sitios.

La extracción debe respetar términos, permisos, derechos de autor y restricciones de acceso. No se debe prometer que todas las páginas serán extraíbles.

Las reseñas, imágenes de compradores y contenido de terceros no deben republicarse sin una base de uso autorizada. Si no se pueden usar, generar resúmenes propios a partir de datos permitidos o pedir contenido al vendedor.

El precio original es una referencia y puede cambiar; el vendedor define el precio final y asume la gestión de inventario, compra y entrega en el MVP.

Los pagos integrados de marketplace dependen de la aprobación y configuración de Mercado Pago. No almacenar credenciales de pago del vendedor; usar OAuth y secretos cifrados.

Definir políticas de privacidad, términos del servicio, devoluciones, manejo de datos de compradores y responsabilidades de vendedor/plataforma antes del lanzamiento comercial.

11. Fases sugeridas

Fase 1 — Base SaaS: Auth, dashboard, tiendas, Docker Compose, esquema de datos.

Fase 2 — Importación y agentes: URL → extracción → análisis → contenido de página.

Fase 3 — Editor y publicación: Editor por bloques, preview y URL pública.

Fase 4 — Pedidos y WhatsApp: Checkout de pedido básico, notificaciones y seguimiento.

Fase 5 — Pagos: Payment Links y, tras aprobación, OAuth + Split marketplace.

Fase 6 — Escala: Subdominios, dominios personalizados, planes, analítica y optimización.

12. Definición del producto

Un SaaS de microtiendas asistidas por IA que transforma enlaces de productos de marketplaces en páginas de venta editables y alojadas en la plataforma. Cada vendedor administra su tienda, recibe pedidos y coordina pagos y entregas mediante WhatsApp o Mercado Pago.