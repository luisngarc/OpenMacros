<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cover-dark.jpg">
  <img src="docs/media/cover-light.jpg" alt="OpenMacros food diary and meal scanner on two handheld screens" width="100%">
</picture>

# OpenMacros

[English](README.md) · [Ver la demostración](docs/media/walkthrough.gif) · [Guía completa en inglés](docs/GUIDE.md)

OpenMacros es un diario de comidas que guarda sus datos en tu dispositivo. Puedes escanear un código de barras, leer una etiqueta nutricional o pesar una ración y exportar el diario como CSV, JSON o SQLite.

## Registra una comida

Pulsa **Explorar demo** para abrir una semana de ejemplo. Elige un alimento del catálogo, ajusta su peso y guarda la ración. En **Ajustes** puedes exportar el diario o empezar uno vacío.

- **Del envase al plato.** Los códigos conocidos se buscan en tu catálogo. Los nuevos se consultan en Open Food Facts. El lector de etiquetas reconoce el texto en el dispositivo.
- **Pesa lo que comes.** Descuenta la tara del recipiente, guarda tu medida habitual o registra el peso cocinado de una receta para repartirla en raciones.
- **Controla lo que compartes.** La IA es opcional. Si envías una estimación a un proveedor, puedes corregir los ingredientes antes de guardar. La sincronización opcional cifra el diario para enviarlo a tu propio archivo WebDAV.

## Instalar con Docker

```sh
git clone https://github.com/luisngarc/OpenMacros.git
cd OpenMacros
docker compose up --build -d
```

Abre [localhost:8080](http://localhost:8080). [Desplegar en tu cuenta de Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fluisngarc%2FOpenMacros)

## Licencia

El código propio se distribuye bajo la GNU AGPL v3 o posterior. Si ofreces una versión modificada por red, facilita a sus usuarios el código fuente correspondiente. [Licencia](LICENSE) · [Permisos y avisos](NOTICE.md) · [Seguridad](SECURITY.md)
