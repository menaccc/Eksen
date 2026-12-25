# Eksen CAD/CAM

**0.46 Beta** · [Türkçe](README.md) · [Contributing](CONTRIBUTING.md)

Eksen is a Turkish-language desktop CAD/CAM application built on FreeCAD. Sketch on a face, add or cut material, inspect assemblies and plan machining operations against a defined stock. The web interface connects to a local Python server bound to `127.0.0.1`.

**Personal and internal business use is free.** You may sell your own designs and manufactured parts. Selling Eksen, redistributing it or offering it as a service requires [prior written permission](#license).

## Screenshots

**Part design** · Bearing plate dimensions, feature tree and plate settings. Click any screenshot to enlarge it.

[![Eksen showing a 144 × 96 × 16 mm bearing plate with four pockets and five holes](docs/screenshots/part.png)](docs/screenshots/part.png)

| Assembly | Technical drawing | CAM |
| :---: | :---: | :---: |
| [![Flange with a circular pattern of eight pins](docs/screenshots/assembly.png)](docs/screenshots/assembly.png) | [![Four dimensioned views of a mounting plate](docs/screenshots/drawing.png)](docs/screenshots/drawing.png) | [![Face milling toolpath over aluminum stock](docs/screenshots/cam.png)](docs/screenshots/cam.png) |

## Quick start

1. Install [FreeCAD](https://www.freecad.org/downloads.php) with Python, Part, Sketcher and CAM. The tested configuration is Windows 11 x64 with FreeCAD 26.3.0.
2. Extract the source and run `Eksen.cmd`. If detection fails, select the FreeCAD executable. To try a stock example, launch `Eksen_Kutuk.cmd`.
3. Open a STEP file with **Ctrl+O**. Shift-drop a file to preview it. Use **Ctrl+S** to save a native `.eksen` project.
4. Close the window and press **Ctrl+C** in the server terminal to end the session.

The optional Windows launcher can be compiled with `build-launcher.cmd`. Keep the resulting executable next to the source files. The Linux launcher, `sh Eksen.sh`, requires a Python interpreter compatible with FreeCAD. Linux was not verified for this build.

## 3D printing

With FreeCAD and OrcaSlicer installed on Windows, run `Eksen_Dilimle.cmd` for a sample flange. Use **Dilimleme** for the active model or **STL aç** to import an STL. Set the printer, nozzle, filament and placement. Use Shift + click to reposition the center. **Tablayı dilimle** runs the separately installed OrcaSlicer locally. Review extrusion paths, time, filament use and warnings in **Önizle** before saving G-code or a sliced `.gcode.3mf`. No job is sent to a printer.

Tested with the stock profiles in OrcaSlicer 2.4.2 for the Elegoo Centauri Carbon and Bambu Lab P1S on textured PEI, with a 0.4 or 0.6 mm nozzle. Supports one plate and one material (PLA, PETG or ABS), up to 16 copies of one model, 64 MiB per STL and 200,000 triangles including copies. Verify the physical setup before using any output. Without OrcaSlicer you can still prepare and export an STL.

## Scope

- Large STEP files are read from disk by an isolated worker starting at 32 MiB. Disk space and available memory still matter.
- Complex assemblies open in a WebGL 2 preview with up to 25,000 occurrences and five million triangles. Select a suitable solid to edit it in a separate tab. Keep the original file for extraction. STEP sources above 128 MiB are excluded from project ZIPs.
- The source distribution uses custom hole sizes and presets. It does not bundle the ISO 273 diameter table.
- Advanced CAM tools use NumPy, Shapely 2 and OpenCAMLib in FreeCAD's Python environment.

**Treat all NC output as a draft.** Verify the controller, work offsets, tools, fixtures and travel limits before machine use. Catalog entries do not certify a machine.

## Support Eksen

If Eksen helps in your workshop, consider a voluntary donation to support development. [Contact the project owner about supporting Eksen](https://github.com/menaccc/Eksen/issues/new?title=Supporting%20Eksen). This is a public page. Keep personal and payment details private.

Donations are optional and grant no additional license rights.

## License

The [Eksen CAD/CAM Use License 1.0](LICENSE) allows personal and internal business use, including private adaptations. The source is available for inspection with restrictions on redistribution.

- You can charge for design and manufacturing work and sell your own drawings, models, CNC programs and finished parts without owing Eksen royalties.
- Share the official repository link so others can obtain Eksen directly.
- Obtain prior written permission to sell or redistribute Eksen, including modified versions and bundles, or to give third parties access to its functionality as a service. These restrictions also apply to free distribution and hosting.

[Request written permission](https://github.com/menaccc/Eksen/issues/new?title=Eksen%20license%20request). A request alone does not grant permission. GitHub's terms govern viewing and forking on the platform.

Fonts and external dependencies retain their own licenses. See [third-party notices](THIRD_PARTY_NOTICES.md).
