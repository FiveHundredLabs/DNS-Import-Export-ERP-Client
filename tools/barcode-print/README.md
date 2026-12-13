# Windows barcode printer pilot for the web ERP

The React settings page uses the NestJS inventory access endpoint and an on-demand Windows native messaging host. The helper has no desktop UI and opens no network port. Install it on the stock workstation.

1. Install the Windows x64 .NET 10 Desktop Runtime and the printer manufacturer's driver. Load 50 × 30 mm stock. If necessary, define that form in Printing Preferences.
2. For a development pilot, load the extension directory from this folder as an unpacked extension in Chrome and Edge. Record each browser's extension ID. For managed deployment use fixed published extension IDs. The pilot manifest and worker restrict web access to the DNS ERP HTTPS origin and its testing API. Review those exact origins for the deployment.
3. From the frontend root publish the native host with `dotnet publish tools/barcode-print/host -c Release --self-contained false -o tools/barcode-print/out`. In elevated 64-bit PowerShell run `.\tools\barcode-print\install.ps1 -ChromeId YOUR_CHROME_ID -EdgeId YOUR_EDGE_ID`. Code signing and store publication are release steps.
4. Configure VITE_BARCODE_CHROME_ID and VITE_BARCODE_EDGE_ID in the frontend build environment with those IDs. Rebuild the frontend and deploy the accompanying NestJS access endpoint.
5. Sign in as Stock Keeper or Stock Manager. Open Settings / Barcode Printer Configuration, refresh printers, select the thermal queue and print the test sticker. Measure the output, check the edges and scan for TEST-123456. Repeat in the other browser. Confirm a different ERP role is denied the route and access endpoint.
6. For a read-only diagnostic run `node tools/barcode-print/probe.cjs list` or `node tools/barcode-print/probe.cjs validate "Xprinter XP-80"`. Validation checks the Windows ticket, not the stock physically loaded.

This first phase supports a test job at the original size. Shared configuration persistence, other media sizes and production bulk-job integration belong to subsequent phases.
