import {expect, test} from '@playwright/test';

test.describe('CREOVA End-to-End Studio Suite', () => {
  test('switches Light & Colorful Neumorphism themes and persists across reload', async ({page}) => {
    await page.goto('/');
    await expect(page.getByRole('heading', {name: 'Dashboard'})).toBeVisible();

    // Verify default light theme attribute
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Toggle to Colorful Neumorphism from top bar
    await page.getByRole('button', {name: /Colorful/i}).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'colorful');

    // Reload and confirm theme persists without flash
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'colorful');
  });

  test('creates a project, adds & edits canvas objects, saves, reloads, and exports PNG', async ({
    page,
  }) => {
    await page.goto('/');

    // Create new project via New Project modal
    await page.getByRole('button', {name: /New Project/i}).first().click();
    const nameInput = page.getByPlaceholder('Enter project name');
    await nameInput.fill('Playwright Poster');
    await page.getByRole('button', {name: /Create Canvas/i}).click();

    // Should navigate into Design Canvas
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // Click-to-select -> Drag-draw live preview & place Rectangle + Text object on the artboard
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const artboard = page.locator('svg.cursor-crosshair').first();
    const box = await artboard.boundingBox();
    if (box) {
      await page.mouse.move(box.x + 80, box.y + 70);
      await page.mouse.down();
      await page.mouse.move(box.x + 210, box.y + 160, {steps: 5});
      await page.mouse.up();
    }
    await page.getByTitle('Add Text').click();
    await artboard.click({position: {x: 240, y: 140}});

    // Check Layers panel updates to show 2 objects
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (2)')).toBeVisible();

    // Save explicitly
    await page.getByRole('button', {name: 'Save', exact: true}).click();
    await expect(page.getByText('Saved locally').first()).toBeVisible();

    // Export PNG and verify download
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', {name: /Export PNG/i}).click(),
    ]);
    expect(download.suggestedFilename()).toContain('playwright-poster.png');

    // Reload page and confirm project persists in Project Library
    await page.reload();
    await page.getByRole('button', {name: /Project Library/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Project Library'})).toBeVisible();
    await expect(page.getByText('Playwright Poster').first()).toBeVisible();

    // Verify Dashboard Trash Delete & Restore workflow
    await page.getByRole('button', {name: /Dashboard/i}).first().click();
    await page.getByRole('button', {name: 'Delete Playwright Poster'}).click();
    await page.getByRole('button', {name: /Trash \(1\)/i}).click();
    await expect(page.getByText('Playwright Poster').first()).toBeVisible();
    await page.getByRole('button', {name: 'Restore'}).first().click();
    await page.getByRole('button', {name: /Active \(1\)/i}).click();
    await expect(page.getByText('Playwright Poster').first()).toBeVisible();
  });

  test('visits all creative utility workspaces and restores a backup bundle', async ({page}) => {
    await page.goto('/');

    // Color Lab
    await page.getByRole('button', {name: /Color Lab/i}).first().click();
    await expect(page.getByText('Color Inspector')).toBeVisible();
    await expect(page.getByText('WCAG Contrast Checker')).toBeVisible();

    // Gradient Studio
    await page.getByRole('button', {name: /Gradient Studio/i}).first().click();
    await expect(page.getByText('Gradient Controls')).toBeVisible();

    // Typography Lab + Google/Custom Font Manager
    await page.getByRole('button', {name: /Typography Lab/i}).first().click();
    await expect(page.getByText('Modular Type Scale')).toBeVisible();
    await page.getByTitle('Load Google Font or upload custom font (.ttf/.otf/.woff)').first().click();
    await expect(page.getByText('Google & Custom Fonts')).toBeVisible();
    await page.getByPlaceholder('Any Google Font (e.g. Syne, Lobster)').first().fill('Poppins');
    await page.getByRole('button', {name: 'Load', exact: true}).first().click();

    // Mockup Studio
    await page.getByRole('button', {name: /Mockup Studio/i}).first().click();
    await expect(page.getByText('Mockup Stage')).toBeVisible();

    // Command Palette (Ctrl+K) -> Project Library -> Backup Export
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', {name: 'Command palette'})).toBeVisible();
    await page.getByText('Open Project Library').click();
    await expect(page.getByRole('heading', {name: 'Project Library'})).toBeVisible();

    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', {name: /Backup All/i}).click(),
    ]);
    expect(backupDownload.suggestedFilename()).toContain('creova-backup-');
    const backupPath = await backupDownload.path();
    expect(backupPath).toBeTruthy();

    // Restore the exported backup file cleanly
    const fileInput = page.locator('input[type="file"][accept=".json"]');
    await fileInput.setInputFiles(backupPath!);
    await expect(page.getByText('Full backup restored')).toBeVisible();
  });

  test('continues functioning while offline', async ({context, page}) => {
    await page.goto('/');
    await expect(page.getByRole('heading', {name: 'Dashboard'})).toBeVisible();

    // Wait for Workbox Service Worker to finish precaching and control the page
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {once: true});
          setTimeout(resolve, 2500);
        });
      }
    });

    // Simulate offline network state
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    await expect(page.getByText('Offline', {exact: true})).toBeVisible();

    // Navigate workspaces offline using precached chunks
    await page.getByRole('button', {name: /Color Lab/i}).first().click();
    await expect(page.getByText('Color Inspector')).toBeVisible();

    // Reload page completely offline and confirm app boots from SW cache
    await page.reload();
    await expect(page.getByRole('heading', {name: 'Dashboard'})).toBeVisible();
  });

  test('enforces workspace removals, fixed template customization, exact shape placement, and Illustrator Shape Builder', async ({
    page,
  }) => {
    await page.goto('/');

    // Confirm removed workspaces are absent from navigation & dashboard
    for (const removed of [
      /Website Builder/i,
      /Task Manager/i,
      /Notes & Docs/i,
      /Asset Workshop/i,
      /Shadow & Shape Lab/i,
      /Project Hub/i,
    ]) {
      await expect(page.getByRole('button', {name: removed})).toHaveCount(0);
    }

    // Advanced Dashboard: check live metrics & Canva format filter tabs
    await expect(page.getByText('What will you design today?')).toBeVisible();
    await page.getByRole('button', {name: 'CV / Resume', exact: true}).click();
    await expect(page.getByText('Modern Editorial CV (A4)')).toBeVisible();
    await page.getByRole('button', {name: 'Logos', exact: true}).click();
    await expect(page.getByText('Geometric Prism Logo')).toBeVisible();

    // Verify collapsed sidebar toggle keeps icons clearly visible and unclipped
    await page.getByRole('button', {name: 'Collapse sidebar'}).click();
    await expect(page.getByRole('button', {name: 'Expand sidebar'})).toBeVisible();
    await expect(page.getByRole('button', {name: /Design Canvas/i}).first()).toBeVisible();

    // Multi-page Design Canvas: confirm Canva Templates drawer tab was removed & Vector Elements drawer is closed by default
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByTitle('Canva Templates (CV, Logo, Poster)')).toHaveCount(0);
    await expect(page.getByText('Vector Elements')).toHaveCount(0);
    await page.getByTitle('Vector Elements & Logo Marks').click();
    await expect(page.getByText('Vector Elements')).toBeVisible();
    await page.getByTitle('Vector Elements & Logo Marks').click();

    // Verify exact shape placement + Illustrator Shape Builder mesh grid & freeform merge
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const artboard = page.locator('svg.cursor-crosshair').first();
    const box = (await artboard.boundingBox())!;
    expect(box).toBeTruthy();

    // Draw Rectangle #1 across (120, 120) -> (260, 220)
    await page.mouse.move(box.x + 120, box.y + 120);
    await page.mouse.down();
    await page.mouse.move(box.x + 260, box.y + 220, {steps: 4});
    await page.mouse.up();

    // Draw Circle #2 overlapping Rectangle #1
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Circle').click();
    await page.mouse.move(box.x + 210, box.y + 130);
    await page.mouse.down();
    await page.mouse.move(box.x + 330, box.y + 250, {steps: 4});
    await page.mouse.up();

    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (2)')).toBeVisible();

    // Activate Shape Builder (Shift+M) and verify diagonal mesh overlay renders inside both shapes
    await page.getByTitle(/Shape Builder Tool/i).click();
    const sbOverlay = page.getByTestId('shape-builder-overlay');
    await expect(sbOverlay).toBeVisible();
    expect(await sbOverlay.locator('[data-sb-shape]').count()).toBe(2);

    // Drag along a curved/diagonal trajectory across both overlapping shapes to unite them
    await page.mouse.move(box.x + 165, box.y + 150);
    await page.mouse.down();
    await page.mouse.move(box.x + 215, box.y + 175, {steps: 4});
    await page.mouse.move(box.x + 265, box.y + 195, {steps: 4});
    await page.mouse.up();

    await expect(page.getByText('Merged 2 shapes')).toBeVisible();
    await expect(page.getByText('Layers (1)')).toBeVisible();

    // Page add & confirm Comps/Proto features were removed cleanly
    await expect(page.getByRole('button', {name: 'Page', exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Page', exact: true}).click();
    await expect(page.getByText('Page 2').first()).toBeVisible();
    await expect(page.getByRole('button', {name: 'Comps', exact: true})).toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Proto', exact: true})).toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Preview', exact: true})).toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Start Frame', exact: true})).toHaveCount(0);

    // Templates & Bulk Studio: open, filter Posters & Customize a template cleanly into Canvas
    await page.getByRole('button', {name: /Templates & Bulk/i}).first().click();
    await expect(page.getByText('Editable Templates & Bulk Studio')).toBeVisible();
    await page.getByRole('button', {name: 'Posters', exact: true}).click();
    await expect(page.getByText('Design Exhibition Poster').first()).toBeVisible();
    await page.getByRole('button', {name: 'Customize'}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText(/Layers \(\d+\)/)).toBeVisible();

    // Return to Templates & Bulk to verify Bulk CSV dialog
    await page.getByRole('button', {name: /Templates & Bulk/i}).first().click();
    await page.getByRole('button', {name: /Bulk CSV Create/i}).click();
    await expect(page.getByRole('dialog', {name: 'Bulk CSV design generator'})).toBeVisible();
    await page.getByRole('button', {name: 'Close', exact: true}).click();

    // Brand Kit & Tokens
    await page.getByRole('button', {name: /Brand Kit & Tokens/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Tokens', exact: true})).toBeVisible();
  });

  test('exercises professional Presentation Studio suite: insert objects, edit charts/themes, export PPTX/PDF, and present', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', {name: /Presentation Studio/i}).first().click();

    await expect(page.getByRole('button', {name: 'Present', exact: true})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Reset Layout'})).toBeVisible();

    // Insert Text, Chart, and Table onto the active slide
    await page.getByRole('button', {name: 'Text', exact: true}).click();
    await page.getByRole('button', {name: 'Chart', exact: true}).click();
    await page.getByRole('button', {name: 'Edit Chart Spreadsheet Data'}).click();
    await expect(page.getByRole('dialog', {name: 'Chart Data Spreadsheet Editor'})).toBeVisible();
    await page.getByRole('dialog', {name: 'Chart Data Spreadsheet Editor'}).getByRole('button').first().click();

    await page.getByRole('button', {name: 'Table', exact: true}).click();
    await page.getByRole('button', {name: '+ Row'}).click();

    // Undo / Redo works
    await page.getByTitle('Undo (Ctrl+Z)').click();

    // Apply a Presentation Theme across all slides
    await page.getByRole('button', {name: 'Themes', exact: true}).click();
    await expect(page.getByRole('dialog', {name: 'Presentation Themes and Templates'})).toBeVisible();
    await page.getByRole('button', {name: 'Apply to All Slides'}).first().click();

    // Export genuine PPTX deck
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    await expect(page.getByRole('dialog', {name: 'Export Presentation'})).toBeVisible();
    const [pptxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', {name: /Download PPTX/i}).click(),
    ]);
    expect(pptxDownload.suggestedFilename()).toContain('.pptx');

    // Export genuine PDF deck
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    await page.getByRole('button', {name: /PDF Print Document/i}).click();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', {name: /Download PDF/i}).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toContain('.pdf');

    // Fullscreen Present + Presenter View + Navigation
    await page.getByRole('button', {name: 'Present', exact: true}).click();
    const dialog = page.getByRole('dialog', {name: 'Fullscreen presentation mode'});
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', {name: 'Next', exact: true}).click();
    await expect(dialog.getByText('Slide 2 /')).toBeVisible();
    await dialog.getByRole('button', {name: 'Presenter View', exact: true}).click();
    await expect(dialog.getByText('Next Slide')).toBeVisible();
    await dialog.getByLabel('Exit presentation').click();

    // Upgraded Presentation Studio Infinite Canvas: Minimap removed, Tool Dock, Drag-Draw, Floating Toolbar & Design-Canvas-style Zoom Tool
    await expect(page.getByTestId('slide-canvas-tool-dock')).toBeVisible();
    await expect(page.getByTestId('slide-minimap')).toHaveCount(0);
    await expect(page.getByTestId('slide-tool-zoom')).toBeVisible();
    const slideZoomBadge = page.getByTestId('slide-zoom-indicator');
    await expect(slideZoomBadge).toBeVisible();

    await page.getByTestId('slide-tool-draw-rect').click();
    const slideStage = page.getByTestId('slide-canvas-stage');
    const stBox = (await slideStage.boundingBox())!;
    await page.mouse.move(stBox.x + 260, stBox.y + 180);
    await page.mouse.down();
    await page.mouse.move(stBox.x + 410, stBox.y + 270, {steps: 4});
    await page.mouse.up();
    // Floating toolbar stays hidden on left-click/draw so top rotation handle is unobstructed
    await expect(page.getByTestId('slide-floating-toolbar')).toHaveCount(0);
    // Continuous multi-draw: draw-rect stays active so user can draw a second rect directly
    await page.mouse.move(stBox.x + 80, stBox.y + 180);
    await page.mouse.down();
    await page.mouse.move(stBox.x + 170, stBox.y + 240, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');
    // Right-clicking empty slide opens context menu without floating toolbar
    await page.mouse.click(stBox.x + 20, stBox.y + 20);
    await page.mouse.click(stBox.x + 20, stBox.y + 20, {button: 'right'});
    await expect(page.getByTestId('slide-context-menu')).toBeVisible();
    await expect(page.getByTestId('slide-floating-toolbar')).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Right-clicking an unselected element selects it and reveals slide-floating-toolbar
    await page.mouse.click(stBox.x + 120, stBox.y + 210, {button: 'right'});
    await expect(page.getByTestId('slide-floating-toolbar')).toBeVisible();
    await page.mouse.click(stBox.x + 20, stBox.y + 20);

    // Verify Zoom Tool (Z): click zooms in, Alt+click zooms out, and zoom preset menu switches to 100%
    const zoomBefore = parseInt((await slideZoomBadge.textContent()) || '0', 10);
    await page.getByTestId('slide-tool-zoom').click();
    await page.mouse.click(stBox.x + 200, stBox.y + 160);
    const zoomInVal = parseInt((await slideZoomBadge.textContent()) || '0', 10);
    expect(zoomInVal).toBeGreaterThan(zoomBefore);

    await page.keyboard.down('Alt');
    await page.mouse.click(stBox.x + 200, stBox.y + 160);
    await page.keyboard.up('Alt');
    const zoomOutVal = parseInt((await slideZoomBadge.textContent()) || '0', 10);
    expect(zoomOutVal).toBeLessThan(zoomInVal);

    await slideZoomBadge.click();
    await expect(page.getByTestId('slide-zoom-menu')).toBeVisible();
    await page.getByRole('button', {name: 'Zoom to 100%'}).click();
    await expect(slideZoomBadge).toHaveText('100%');
  });

  test('infinite canvas pan/zoom, minimap, multi-artboards, shortcuts, group/lock, and 5-object scene', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().includes('same key')) {
        errors.push(msg.text());
      }
    });

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // Minimap and Zoom controls are visible
    const minimap = page.getByTestId('canvas-minimap');
    await expect(minimap).toBeVisible();

    const zoomBadge = page.getByTestId('canvas-zoom-indicator');
    const beforeZoomText = await zoomBadge.textContent();
    await page.getByRole('button', {name: 'Zoom in', exact: true}).click();
    const afterZoomText = await zoomBadge.textContent();
    expect(afterZoomText).not.toBe(beforeZoomText);

    // Reset zoom via Ctrl+0
    await page.keyboard.press('Control+0');
    await expect(zoomBadge).toHaveText('100%');

    // Space + drag pan across viewport works cleanly without error
    const viewport = page.getByTestId('infinite-canvas-viewport');
    const vpBox = (await viewport.boundingBox())!;
    await page.keyboard.down('Space');
    await page.mouse.move(vpBox.x + vpBox.width / 2, vpBox.y + vpBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(vpBox.x + vpBox.width / 2 + 90, vpBox.y + vpBox.height / 2 + 50, {
      steps: 4,
    });
    await page.mouse.up();
    await page.keyboard.up('Space');

    // Add a second Artboard side-by-side and verify Minimap updates artboard count
    await page.getByRole('button', {name: 'Page', exact: true}).click();
    await expect(page.getByText('2 artboards')).toBeVisible();

    // Draw two rectangles, duplicate with Ctrl+D, group with Ctrl+G, lock in Layers, verify shortcuts dialog
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    const dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 120, dBox.y + 120);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 220, dBox.y + 190, {steps: 3});
    await page.mouse.up();

    // Floating selection toolbar is NOT shown automatically (keeps rotation handle clear)
    await expect(page.getByTestId('floating-selection-toolbar')).toHaveCount(0);
    await page.keyboard.press('v');
    // Deselect first, then right-click empty canvas in Select mode
    await page.mouse.click(dBox.x + 40, dBox.y + 40);
    await page.mouse.click(dBox.x + 40, dBox.y + 40, {button: 'right'});
    await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
    await expect(page.getByRole('button', {name: 'Fit Artboard to Viewport'})).toBeVisible();
    await page.keyboard.press('Escape');
    // Right-click unselected shape in Select mode -> selects shape & reveals floating-selection-toolbar
    await page.mouse.click(dBox.x + 170, dBox.y + 155, {button: 'right'});
    const canvasCtx = page.getByTestId('canvas-context-menu');
    await expect(canvasCtx).toBeVisible();
    await expect(canvasCtx.getByTestId('floating-selection-toolbar')).toBeVisible();
    // Action inside right-click context menu works cleanly
    await canvasCtx.getByRole('button', {name: 'Duplicate (Ctrl+D)'}).click();
    await expect(canvasCtx).toHaveCount(0);
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (2)')).toBeVisible();

    // Group via Ctrl+A then Ctrl+G
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+g');
    await expect(page.getByText('Layers (1)')).toBeVisible();

    // Lock the Group layer and verify Undo reverts cleanly
    await page.getByTitle('Lock layer').first().click();
    await page.keyboard.press('Control+z');

    // Keyboard shortcuts modal via button
    await page.getByRole('button', {name: 'Keyboard shortcuts'}).click();
    await expect(page.getByRole('dialog', {name: 'Keyboard shortcuts'})).toBeVisible();
    await page.getByLabel('Close shortcuts dialog').click();

    // Verify 5-object scene persistence across IndexedDB reload
    await page.evaluate(async () => {
      const req = indexedDB.open('creova_studio_db');
      await new Promise<void>((resolve, reject) => {
        req.onsuccess = () => {
          const idb = req.result;
          const tx = idb.transaction('documents', 'readwrite');
          const store = tx.objectStore('documents');
          const allReq = store.getAll();
          allReq.onsuccess = () => {
            const docs = allReq.result as Array<Record<string, unknown>>;
            const doc = docs[0];
            if (!doc) {
              resolve();
              return;
            }
            const objs = Array.from({length: 5}, (_, i) => ({
              type: 'Rect',
              version: '7.4.0',
              originX: 'left',
              originY: 'top',
              left: 80 + i * 90,
              top: 120,
              width: 64,
              height: 48,
              fill: i % 2 === 0 ? '#8174D9' : '#C6F1DF',
              creovaId: `scene-${i}`,
              creovaName: `Node ${i}`,
            }));
            const pages = (doc.pages as Array<Record<string, unknown>>) || [];
            if (pages[0]) {
              pages[0].fabricJson = JSON.stringify({version: '7.4.0', objects: objs});
            }
            doc.fabricJson = JSON.stringify({version: '7.4.0', objects: objs});
            store.put(doc);
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    await page.reload();
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (5)')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('advanced corner radius system controls all shape types, every individual corner, styles, and live canvas handles', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // 1. Draw a Rectangle -> open Split Independent Corners -> customize individual corners + Chamfer style
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    let drawOverlay = page.locator('svg.cursor-crosshair').first();
    let dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 120, dBox.y + 120);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 320, dBox.y + 240, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    const cornerPanel = page.getByTestId('corner-radius-panel');
    await expect(cornerPanel).toBeVisible();
    await expect(cornerPanel.getByText('4 corners')).toBeVisible();

    // Drag Live Corner Handle on the canvas directly
    const liveOverlay = page.getByTestId('live-corner-handles-overlay');
    await expect(liveOverlay).toBeVisible();
    const handle0 = page.getByTestId('live-corner-handle-0');
    const hBox = (await handle0.boundingBox())!;
    await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(hBox.x + 22, hBox.y + 22, {steps: 3});
    await page.mouse.up();

    // Switch to Independent Corners and set Top-Left = 42, Top-Right = 0, Style = Chamfer
    await cornerPanel.getByRole('button', {name: 'Toggle independent corners'}).click();
    const tlInput = cornerPanel.getByLabel('Top-Left corner radius');
    await tlInput.fill('42');
    await tlInput.dispatchEvent('change');
    const trInput = cornerPanel.getByLabel('Top-Right corner radius');
    await trInput.fill('0');
    await trInput.dispatchEvent('change');
    await cornerPanel.getByRole('button', {name: 'Chamfer'}).click();

    // 2. Draw a 5-Point Star -> verify 10 pts Star detection, Outer Tips + Inner Valleys sliders, and Squircle style
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Star').click();
    drawOverlay = page.locator('svg.cursor-crosshair').first();
    dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 380, dBox.y + 120);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 540, dBox.y + 280, {steps: 4});
    await page.mouse.up();

    await expect(cornerPanel.getByText('10 pts · Star')).toBeVisible();
    await cornerPanel.getByRole('button', {name: 'Squircle'}).click();
    await cornerPanel.getByRole('button', {name: 'Toggle independent corners'}).click();
    await expect(cornerPanel.getByLabel('Star outer tips radius')).toBeVisible();
    await expect(cornerPanel.getByLabel('Star inner valleys radius')).toBeVisible();
    await expect(cornerPanel.getByLabel('Tip 1 corner radius')).toBeVisible();
    await expect(cornerPanel.getByLabel('Valley 1 corner radius')).toBeVisible();

    const tipInput = cornerPanel.getByLabel('Tip 1 corner radius');
    await tipInput.fill('14');
    await tipInput.dispatchEvent('change');
    const valleyInput = cornerPanel.getByLabel('Valley 1 corner radius');
    await valleyInput.fill('8');
    await valleyInput.dispatchEvent('change');

    // 3. Draw a Pentagon -> verify 5 corners + Scoop style & persistence across reload
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Pentagon').click();
    drawOverlay = page.locator('svg.cursor-crosshair').first();
    dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 180, dBox.y + 260);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 310, dBox.y + 390, {steps: 4});
    await page.mouse.up();

    await expect(cornerPanel.getByText('5 corners')).toBeVisible();
    await cornerPanel.getByRole('button', {name: 'Scoop'}).click();
    const uniInput = cornerPanel.getByLabel('Uniform corner radius', {exact: true});
    await uniInput.fill('18');

    // Save, reload, and verify all 3 custom-cornered objects persist cleanly
    await page.getByRole('button', {name: 'Save', exact: true}).click();
    await expect(page.getByText('· Saved locally')).toBeVisible();
    await page.reload();
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (3)')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('direct multi-corner selection, parametric Arc, planar Divide boolean, Direct Node Selection (A), and SVG export warnings', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // 1. Draw a Rectangle and directly select specific corners (Top-Left + Bottom-Right)
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    let drawOverlay = page.locator('svg.cursor-crosshair').first();
    let dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 100, dBox.y + 100);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 300, dBox.y + 240, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    const cornerSelector = page.getByTestId('direct-corner-selector');
    await expect(cornerSelector).toBeVisible();

    await cornerSelector.getByRole('button', {name: 'Select corner Top-Left'}).click();
    await cornerSelector.getByRole('button', {name: 'Select corner Bottom-Right'}).click();

    await expect(page.getByTestId('live-corner-handle-0')).toHaveAttribute('data-corner-selected', 'true');
    await expect(page.getByTestId('live-corner-handle-2')).toHaveAttribute('data-corner-selected', 'true');
    await expect(page.getByTestId('live-corner-handle-1')).toHaveAttribute('data-corner-selected', 'false');

    const selRadiusInput = cornerSelector.getByLabel('Selected corners radius', {exact: true});
    await selRadiusInput.fill('38');
    await selRadiusInput.dispatchEvent('change');

    // Exercise custom neumorphic NumberStepper Increase/Decrease buttons
    const selStepper = selRadiusInput.locator('..').locator('..');
    await selStepper.getByRole('button', {name: 'Increase'}).click();
    await expect(selRadiusInput).toHaveValue('39');
    await selStepper.getByRole('button', {name: 'Decrease'}).click();
    await expect(selRadiusInput).toHaveValue('38');

    // Switch to Independent breakdown and verify ONLY TL & BR updated to 38 while TR & BL remain 16
    const cornerPanel = page.getByTestId('corner-radius-panel');
    await expect(cornerPanel.getByLabel('Top-Left corner radius')).toHaveValue('38');
    await expect(cornerPanel.getByLabel('Top-Right corner radius')).toHaveValue('16');
    await expect(cornerPanel.getByLabel('Bottom-Right corner radius')).toHaveValue('38');
    await expect(cornerPanel.getByLabel('Bottom-Left corner radius')).toHaveValue('16');

    // Clicking a canvas corner handle directly selects only that handle
    const handle1 = page.getByTestId('live-corner-handle-1');
    const h1Box = (await handle1.boundingBox())!;
    await page.mouse.click(h1Box.x + h1Box.width / 2, h1Box.y + h1Box.height / 2);
    await expect(page.getByTestId('live-corner-handle-1')).toHaveAttribute('data-corner-selected', 'true');
    await expect(page.getByTestId('live-corner-handle-0')).toHaveAttribute('data-corner-selected', 'false');

    // 2. Draw a parametric Arc and adjust its live parameters panel
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Arc').click();
    drawOverlay = page.locator('svg.cursor-crosshair').first();
    dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 360, dBox.y + 100);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 500, dBox.y + 240, {steps: 4});
    await page.mouse.up();

    await expect(page.getByTestId('primitive-params-panel')).toBeVisible();

    // 3. Draw an overlapping Rectangle over the first Rectangle -> Planar Divide boolean
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    drawOverlay = page.locator('svg.cursor-crosshair').first();
    dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 180, dBox.y + 140);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 340, dBox.y + 260, {steps: 4});
    await page.mouse.up();

    // Select all objects & execute Divide boolean across overlapping geometry
    await page.keyboard.press('Control+a');
    await page.getByTestId('boolean-ops-panel').getByRole('button', {name: 'divide'}).click();
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText(/Layers \([3-9]\)/)).toBeVisible();

    // Click first layer in Layers panel (guaranteed Path), return to Props tab, activate Direct Node Selection Tool (A)
    await page.getByText(/divide Piece 1/i).first().click();
    await page.getByRole('button', {name: 'Props', exact: true}).click();
    await page.getByRole('button', {name: 'Direct Node Selection Tool'}).click();
    const nodeOverlay = page.getByTestId('direct-node-overlay');
    await expect(nodeOverlay).toBeVisible();
    const anchor0 = page.getByTestId('node-anchor-0-0');
    await expect(anchor0).toBeVisible();
    const a0Box = (await anchor0.boundingBox())!;
    await page.mouse.click(a0Box.x + a0Box.width / 2, a0Box.y + a0Box.height / 2);
    await expect(nodeOverlay.locator('[data-node-selected="true"]')).toHaveCount(1);
    await expect(page.getByText(/Direct Node Tool \(1 selected\)/)).toBeVisible();
    await page.keyboard.press('ArrowRight');

    // Verify unedited anchor 1 stays anchored when dragging anchor 0 outward
    const anchor1 = page.getByTestId('node-anchor-0-1');
    const a1Before = (await anchor1.boundingBox())!;
    await page.mouse.move(a0Box.x + a0Box.width / 2, a0Box.y + a0Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(a0Box.x + a0Box.width / 2 - 28, a0Box.y + a0Box.height / 2 - 22, {steps: 4});
    await page.mouse.up();
    const a1After = (await anchor1.boundingBox())!;
    expect(Math.abs(a1After.x - a1Before.x)).toBeLessThanOrEqual(4);
    expect(Math.abs(a1After.y - a1Before.y)).toBeLessThanOrEqual(4);

    // Click empty canvas and drag anchor 1 to verify Direct Node Mode stays active across sequential edits
    await page.mouse.click(a0Box.x - 50, a0Box.y - 50);
    await expect(nodeOverlay).toBeVisible();
    const a1Box = (await anchor1.boundingBox())!;
    await page.mouse.move(a1Box.x + a1Box.width / 2, a1Box.y + a1Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(a1Box.x + a1Box.width / 2 + 18, a1Box.y + a1Box.height / 2 - 14, {steps: 3});
    await page.mouse.up();
    await expect(nodeOverlay).toBeVisible();

    // Return to Select tool, enable Inner Shadow, and inspect SVG Export compatibility warnings
    await page.keyboard.press('v');
    await page.getByText('Inner Shadow').click();
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    await page.getByRole('button', {name: 'svg', exact: true}).click();
    await expect(page.getByTestId('svg-export-warnings')).toBeVisible();
    await page.getByRole('button', {name: 'Close export modal'}).click();

    // Custom numeric input beyond slider limits (Warp Skew X max slider ±45 -> type 75)
    const skewCustomInput = page.getByLabel('Warp skew X degrees');
    await skewCustomInput.fill('75');
    await expect(skewCustomInput).toHaveValue('75');

    // Direct Edit Nodes on Canvas stays active across multiple node edits & empty canvas clicks until Done
    await page.getByRole('button', {name: 'Direct Edit Nodes on Canvas'}).click();
    await expect(nodeOverlay).toBeVisible();
    const n0 = page.getByTestId('node-anchor-0-0');
    const n0Box = (await n0.boundingBox())!;
    await page.mouse.move(n0Box.x + n0Box.width / 2, n0Box.y + n0Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(n0Box.x - 14, n0Box.y - 10, {steps: 3});
    await page.mouse.up();
    await expect(nodeOverlay).toBeVisible();
    // Click empty area inside node overlay (away from minimap) -> remains in node edit mode!
    const vpRect = (await page.getByTestId('infinite-canvas-viewport').boundingBox())!;
    await page.mouse.click(vpRect.x + 80, vpRect.y + 80);
    await expect(nodeOverlay).toBeVisible();
    const n1 = page.getByTestId('node-anchor-0-1');
    const n1Box = (await n1.boundingBox())!;
    await page.mouse.move(n1Box.x + n1Box.width / 2, n1Box.y + n1Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(n1Box.x + 12, n1Box.y - 8, {steps: 3});
    await page.mouse.up();
    await expect(nodeOverlay).toBeVisible();
    await page.getByRole('button', {name: 'Done Editing Canvas Nodes'}).click();
    await expect(nodeOverlay).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('applies neumorphic pillow style only on active sidebar nav and opens Studio Help & Shortcuts modal', async ({
    page,
  }) => {
    await page.goto('/');

    // Active nav button uses .neu-nav-pillow while inactive nav buttons do not
    const dashboardBtn = page.getByRole('button', {name: 'Dashboard'}).first();
    await expect(dashboardBtn).toHaveClass(/neu-nav-pillow/);
    const settingsBtn = page.getByRole('button', {name: 'Settings'}).first();
    await expect(settingsBtn).not.toHaveClass(/neu-nav-pillow/);

    // Help & Guide button sits below Settings and opens Studio Help & Shortcuts modal
    const helpBtn = page.getByTestId('sidebar-help-btn');
    await expect(helpBtn).toBeVisible();
    const sBox = (await settingsBtn.boundingBox())!;
    const hBox = (await helpBtn.boundingBox())!;
    expect(hBox.y).toBeGreaterThan(sBox.y);

    await helpBtn.click();
    const helpModal = page.getByTestId('studio-help-modal');
    await expect(helpModal).toBeVisible();
    await expect(helpModal.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();
    await expect(helpModal.getByRole('heading', {name: 'Brand Kit & Tokens'})).toBeVisible();
    await expect(helpModal.getByRole('heading', {name: 'Color Lab'})).toBeVisible();

    await helpModal.getByRole('button', {name: /Keyboard Shortcuts/i}).click();
    await expect(helpModal.getByRole('heading', {name: 'Pen & Direct Node Editing'})).toBeVisible();
    await expect(helpModal.getByRole('heading', {name: 'Presentation Studio'})).toBeVisible();
    await helpModal.getByLabel('Close help modal').click();
    await expect(helpModal).toHaveCount(0);
  });

  test('supports continuous multi-draw, custom slider numbers beyond range max, and persistent node editing on canvas', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();

    // Custom numeric input beyond slider max (Snap Sensitivity max=18 -> enter 45)
    const snapInput = page.getByLabel('Snap sensitivity px', {exact: true});
    await snapInput.fill('45');
    await snapInput.blur();
    await expect(snapInput).toHaveValue('45');

    // Continuous multi-draw: draw two rectangles sequentially without re-picking tool
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    const box = (await drawOverlay.boundingBox())!;

    await page.mouse.move(box.x + 120, box.y + 120);
    await page.mouse.down();
    await page.mouse.move(box.x + 240, box.y + 210, {steps: 3});
    await page.mouse.up();

    // Immediately draw second rectangle while tool stays active
    await page.mouse.move(box.x + 280, box.y + 140);
    await page.mouse.down();
    await page.mouse.move(box.x + 400, box.y + 240, {steps: 3});
    await page.mouse.up();

    await page.keyboard.press('v');
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (2)')).toBeVisible();

    // Convert last rectangle to Vector Path and enter Direct Edit Nodes on Canvas
    await page.getByRole('button', {name: 'Props', exact: true}).click();
    await page.getByRole('button', {name: 'Convert to Path'}).click();
    const nodeOverlay = page.getByTestId('direct-node-overlay');
    await expect(nodeOverlay).toBeVisible();

    // Edit anchor 0, click empty space, edit anchor 1, undo -> stays in Node Edit Mode until Done
    const a0 = (await page.getByTestId('node-anchor-0-0').boundingBox())!;
    await page.mouse.move(a0.x + a0.width / 2, a0.y + a0.height / 2);
    await page.mouse.down();
    await page.mouse.move(a0.x - 16, a0.y - 16, {steps: 3});
    await page.mouse.up();
    await expect(nodeOverlay).toBeVisible();

    await page.mouse.click(box.x + 40, box.y + 40);
    await expect(nodeOverlay).toBeVisible();

    const a1 = (await page.getByTestId('node-anchor-0-1').boundingBox())!;
    await page.mouse.move(a1.x + a1.width / 2, a1.y + a1.height / 2);
    await page.mouse.down();
    await page.mouse.move(a1.x + 20, a1.y - 12, {steps: 3});
    await page.mouse.up();
    await expect(nodeOverlay).toBeVisible();

    await page.keyboard.press('Control+z');
    await expect(nodeOverlay).toBeVisible();

    // Only exits when user clicks Done Editing Canvas Nodes
    await page.getByRole('button', {name: 'Done Editing Canvas Nodes'}).click();
    await expect(nodeOverlay).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('provides responsive, full-canvas editing UX on tablet portrait and landscape viewports', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Portrait Tablet (820x1180): slide-over navigation, full-width Design Canvas, overlay Props/Layers/Vector drawers & Actions button
    await page.setViewportSize({width: 820, height: 1180});
    await page.goto('/');
    await expect(page.getByRole('heading', {name: 'Dashboard'})).toBeVisible();

    const menuBtn = page.getByRole('button', {name: 'Open menu'});
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // Right inspector defaults closed on tablet so canvas gets maximum width
    await expect(page.getByTestId('canvas-inspector-drawer')).toHaveCount(0);
    const viewport = page.getByTestId('infinite-canvas-viewport');
    const vpBox = (await viewport.boundingBox())!;
    expect(vpBox.width).toBeGreaterThan(580);

    // Open & close Props/Layers overlay drawer via tablet quick toggles
    await page.getByTestId('tablet-props-toggle').click();
    await expect(page.getByTestId('canvas-inspector-drawer')).toBeVisible();
    await page.getByTestId('tablet-layers-toggle').click();
    await expect(page.getByText('Layers (0)')).toBeVisible();
    await page.getByRole('button', {name: 'Close inspector drawer'}).click();
    await expect(page.getByTestId('canvas-inspector-drawer')).toHaveCount(0);

    // Vector Elements drawer opens as overlay without shrinking the canvas
    await page.getByTitle('Vector Elements & Logo Marks').click();
    await expect(page.getByText('Vector Elements')).toBeVisible();
    const vpBoxAfterLeft = (await viewport.boundingBox())!;
    expect(vpBoxAfterLeft.width).toBeGreaterThan(580);
    await page.getByTitle('Vector Elements & Logo Marks').click();
    await expect(page.getByText('Vector Elements')).toHaveCount(0);

    // Shapes popover positions cleanly inside viewport beside the tool rail
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    const addRectBtn = page.getByTitle('Add Rectangle');
    await expect(addRectBtn).toBeVisible();
    const rectMenuBox = (await addRectBtn.boundingBox())!;
    expect(rectMenuBox.x).toBeGreaterThan(56);
    expect(rectMenuBox.x + rectMenuBox.width).toBeLessThan(820);

    // Draw a rectangle -> tablet Actions button appears -> opens canvas-context-menu cleanly
    await addRectBtn.click();
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    const dBox = (await drawOverlay.boundingBox())!;
    await page.mouse.move(dBox.x + 120, dBox.y + 140);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 280, dBox.y + 250, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    const tabletActions = page.getByTestId('tablet-selection-actions-btn');
    await expect(tabletActions).toBeVisible();
    await tabletActions.click();
    await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
    await page.keyboard.press('Escape');

    // 2. Landscape Tablet (1024x768): Presentation Studio full-stage width, slide-over Slides & Format drawers, scrollable tool dock
    await page.setViewportSize({width: 1024, height: 768});
    await page.getByRole('button', {name: 'Open menu'}).click();
    await page.getByRole('button', {name: /Presentation Studio/i}).first().click();
    await expect(page.getByRole('button', {name: 'Present', exact: true})).toBeVisible();

    await expect(page.getByTestId('slide-left-drawer')).toHaveCount(0);
    await expect(page.getByTestId('slide-inspector-drawer')).toHaveCount(0);
    const stageContainer = page.getByTestId('presentation-stage-container');
    const stageBox = (await stageContainer.boundingBox())!;
    expect(stageBox.width).toBeGreaterThan(700);

    // Tool dock fits cleanly within 1024px viewport
    const toolDockBox = (await page.getByTestId('slide-canvas-tool-dock').boundingBox())!;
    expect(toolDockBox.x).toBeGreaterThanOrEqual(0);
    expect(toolDockBox.x + toolDockBox.width).toBeLessThanOrEqual(1024);

    // Draw a shape on the slide, then open & verify Format & Slides drawers
    await page.getByTestId('slide-tool-draw-rect').click();
    const slideBox = (await page.getByTestId('slide-canvas-stage').boundingBox())!;
    await page.mouse.move(slideBox.x + 160, slideBox.y + 140);
    await page.mouse.down();
    await page.mouse.move(slideBox.x + 300, slideBox.y + 240, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    await page.getByTestId('slide-toggle-right').click();
    await expect(page.getByTestId('slide-inspector-drawer')).toBeVisible();
    await page.getByRole('button', {name: 'Close inspector panel'}).click();
    await expect(page.getByTestId('slide-inspector-drawer')).toHaveCount(0);

    await page.getByTestId('slide-toggle-left').click();
    await expect(page.getByTestId('slide-left-drawer')).toBeVisible();
    await page.getByRole('button', {name: 'Close slides panel'}).click();
    await expect(page.getByTestId('slide-left-drawer')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('supports multi-touch pinch-to-zoom and two-finger pan on Design Canvas, Presentation Studio, and Mockup Studio', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const dispatchTwoFingerGesture = async (
      locator: import('@playwright/test').Locator,
      points: Array<{x1: number; y1: number; x2: number; y2: number}>
    ) => {
      await locator.evaluate((el, seq) => {
        const rect = el.getBoundingClientRect();
        const mkTouch = (id: number, x: number, y: number) =>
          new Touch({
            identifier: id,
            target: el,
            clientX: rect.left + x,
            clientY: rect.top + y,
            pageX: rect.left + x,
            pageY: rect.top + y,
            radiusX: 8,
            radiusY: 8,
            force: 1,
          });

        const first = seq[0];
        const t1Start = mkTouch(1, first.x1, first.y1);
        el.dispatchEvent(
          new TouchEvent('touchstart', {
            touches: [t1Start],
            targetTouches: [t1Start],
            changedTouches: [t1Start],
            bubbles: true,
            cancelable: true,
          })
        );

        const t2Start = mkTouch(2, first.x2, first.y2);
        el.dispatchEvent(
          new TouchEvent('touchstart', {
            touches: [t1Start, t2Start],
            targetTouches: [t1Start, t2Start],
            changedTouches: [t2Start],
            bubbles: true,
            cancelable: true,
          })
        );

        for (let i = 1; i < seq.length; i++) {
          const step = seq[i];
          const t1Move = mkTouch(1, step.x1, step.y1);
          const t2Move = mkTouch(2, step.x2, step.y2);
          el.dispatchEvent(
            new TouchEvent('touchmove', {
              touches: [t1Move, t2Move],
              targetTouches: [t1Move, t2Move],
              changedTouches: [t1Move, t2Move],
              bubbles: true,
              cancelable: true,
            })
          );
        }

        const last = seq[seq.length - 1];
        const t1End = mkTouch(1, last.x1, last.y1);
        const t2End = mkTouch(2, last.x2, last.y2);
        el.dispatchEvent(
          new TouchEvent('touchend', {
            touches: [t2End],
            targetTouches: [t2End],
            changedTouches: [t1End],
            bubbles: true,
            cancelable: true,
          })
        );
        el.dispatchEvent(
          new TouchEvent('touchend', {
            touches: [],
            targetTouches: [],
            changedTouches: [t2End],
            bubbles: true,
            cancelable: true,
          })
        );
      }, points);
    };

    // 1. Portrait Tablet: Design Canvas pinch-to-zoom & two-finger pan (even while Draw Rectangle tool is active)
    await page.setViewportSize({width: 820, height: 1180});
    await page.goto('/');
    await page.getByRole('button', {name: 'Open menu'}).click();
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();

    const designViewport = page.getByTestId('infinite-canvas-viewport');
    const zoomBadge = page.getByTestId('canvas-zoom-indicator');
    const designZoomBefore = parseInt((await zoomBadge.textContent()) || '0', 10);

    // Target the viewport (use the active SVG draw overlay inside viewport when Rectangle tool is active)
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    await dispatchTwoFingerGesture(drawOverlay, [
      {x1: 220, y1: 300, x2: 300, y2: 300},
      {x1: 180, y1: 300, x2: 340, y2: 300},
      {x1: 140, y1: 300, x2: 380, y2: 300},
    ]);

    const designZoomAfter = parseInt((await zoomBadge.textContent()) || '0', 10);
    expect(designZoomAfter).toBeGreaterThan(designZoomBefore + 30);

    // Two-finger pan in Select mode keeps zoom steady and does not create stray layers
    await page.keyboard.press('v');
    await dispatchTwoFingerGesture(designViewport, [
      {x1: 200, y1: 260, x2: 280, y2: 260},
      {x1: 245, y1: 305, x2: 325, y2: 305},
      {x1: 290, y1: 345, x2: 370, y2: 345},
    ]);
    const designZoomAfterPan = parseInt((await zoomBadge.textContent()) || '0', 10);
    expect(Math.abs(designZoomAfterPan - designZoomAfter)).toBeLessThanOrEqual(2);

    await page.getByTestId('tablet-layers-toggle').click();
    await expect(page.getByText('Layers (0)')).toBeVisible();
    await page.getByRole('button', {name: 'Close inspector drawer'}).click();

    // 2. Landscape Tablet: Presentation Studio pinch-to-zoom & two-finger pan
    await page.setViewportSize({width: 1024, height: 768});
    await page.getByRole('button', {name: 'Open menu'}).click();
    await page.getByRole('button', {name: /Presentation Studio/i}).first().click();
    await expect(page.getByRole('button', {name: 'Present', exact: true})).toBeVisible();

    const slideStageContainer = page.getByTestId('presentation-stage-container');
    const slideStage = page.getByTestId('slide-canvas-stage');
    const slideZoomBadge = page.getByTestId('slide-zoom-indicator');
    const slideZoomBefore = parseInt((await slideZoomBadge.textContent()) || '0', 10);

    await dispatchTwoFingerGesture(slideStageContainer, [
      {x1: 300, y1: 240, x2: 380, y2: 240},
      {x1: 260, y1: 240, x2: 420, y2: 240},
      {x1: 220, y1: 240, x2: 460, y2: 240},
    ]);
    const slideZoomAfter = parseInt((await slideZoomBadge.textContent()) || '0', 10);
    expect(slideZoomAfter).toBeGreaterThan(slideZoomBefore + 25);

    const stageRectBefore = (await slideStage.boundingBox())!;
    await dispatchTwoFingerGesture(slideStageContainer, [
      {x1: 260, y1: 220, x2: 340, y2: 220},
      {x1: 320, y1: 260, x2: 400, y2: 260},
    ]);
    const stageRectAfter = (await slideStage.boundingBox())!;
    expect(stageRectAfter.x).toBeGreaterThan(stageRectBefore.x + 30);
    expect(stageRectAfter.y).toBeGreaterThan(stageRectBefore.y + 20);

    // 3. Mockup Studio pinch-to-zoom, two-finger pan, and reset view button
    await page.getByRole('button', {name: 'Open menu'}).click();
    await page.getByRole('button', {name: /Mockup Studio/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Mockup Stage'})).toBeVisible();

    const mockupStage = page.getByTestId('mockup-stage-viewport');
    await expect(page.getByTestId('mockup-reset-view')).toHaveCount(0);

    await dispatchTwoFingerGesture(mockupStage, [
      {x1: 240, y1: 210, x2: 320, y2: 210},
      {x1: 200, y1: 210, x2: 360, y2: 210},
      {x1: 160, y1: 210, x2: 400, y2: 210},
    ]);

    const resetBtn = page.getByTestId('mockup-reset-view');
    await expect(resetBtn).toBeVisible();
    const mockupZoomVal = parseInt((await resetBtn.textContent()) || '0', 10);
    expect(mockupZoomVal).toBeGreaterThan(130);

    await resetBtn.click();
    await expect(page.getByTestId('mockup-reset-view')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('plays advanced preloader logo reveal with top-left to bottom-right diagonal shine', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/', {waitUntil: 'domcontentloaded'});
    const preloader = page.getByTestId('creova-preloader');
    await expect(preloader).toBeVisible();

    const shine = page.getByTestId('preloader-section-shine');
    await expect(shine).toBeAttached();

    // Sample transform at two points during the 2.05s diagonal sweep
    await page.waitForTimeout(800);
    const earlyTransform = await shine.evaluate((el) => getComputedStyle(el).transform);
    await page.waitForTimeout(900);
    const lateTransform = await shine.evaluate((el) => getComputedStyle(el).transform);
    expect(earlyTransform).not.toBe('none');
    expect(lateTransform).not.toBe(earlyTransform);

    // Wait for preloader to smoothly dismiss and reveal Dashboard
    await expect(preloader).toHaveCount(0, {timeout: 5000});
    await expect(page.getByRole('heading', {name: 'Dashboard'})).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('supports Shift accurate 1:1 drawing, Shift+Alt aligned copy, minimal-corner curved Booleans, and focused Shape Builder', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // 1. Shift + Drag Rectangle draws exact 1:1 square regardless of uneven cursor drag
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    const dBox = (await drawOverlay.boundingBox())!;

    await page.keyboard.down('Shift');
    await page.mouse.move(dBox.x + 120, dBox.y + 120);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 260, dBox.y + 175, {steps: 4});
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.keyboard.press('v');

    const wInput = page.getByLabel('Object width', {exact: true});
    const hInput = page.getByLabel('Object height', {exact: true});
    const drawnW = Number(await wInput.inputValue());
    const drawnH = Number(await hInput.inputValue());
    expect(drawnW).toBeGreaterThan(80);
    expect(Math.abs(drawnW - drawnH)).toBeLessThanOrEqual(1);

    const origY = Number(await page.getByLabel('Y position', {exact: true}).inputValue());

    // 2. Shift + Alt + Drag creates an axis-aligned duplicate cleanly
    const objCenterX = dBox.x + 185;
    const objCenterY = dBox.y + 185;
    await page.keyboard.down('Shift');
    await page.keyboard.down('Alt');
    await page.mouse.move(objCenterX, objCenterY);
    await page.mouse.down();
    await page.mouse.move(objCenterX + 180, objCenterY + 18, {steps: 5});
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await page.keyboard.up('Shift');

    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (2)')).toBeVisible();
    await page.getByRole('button', {name: 'Props', exact: true}).click();
    const copiedY = Number(await page.getByLabel('Y position', {exact: true}).inputValue());
    expect(Math.abs(copiedY - origY)).toBeLessThanOrEqual(2);

    // Clear canvas before testing smooth minimal-corner Boolean Subtract & Focused Shape Builder
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (0)')).toBeVisible();

    // 3. Draw 2 overlapping Circles -> Subtract -> verify compact smooth nodes (<= 14 instead of 50+ jagged corners)
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Circle').click();
    const ovBox = (await page.locator('svg.cursor-crosshair').first().boundingBox())!;

    await page.keyboard.down('Shift');
    await page.mouse.move(ovBox.x + 160, ovBox.y + 140);
    await page.mouse.down();
    await page.mouse.move(ovBox.x + 280, ovBox.y + 260, {steps: 4});
    await page.mouse.up();

    await page.mouse.move(ovBox.x + 220, ovBox.y + 140);
    await page.mouse.down();
    await page.mouse.move(ovBox.x + 340, ovBox.y + 260, {steps: 4});
    await page.mouse.up();
    await page.keyboard.up('Shift');

    await page.keyboard.press('v');
    await page.keyboard.press('Control+a');
    await page.getByRole('button', {name: 'Props', exact: true}).click();
    await page.getByTestId('boolean-ops-panel').getByRole('button', {name: 'subtract'}).click();

    await page.getByRole('button', {name: 'Direct Node Selection Tool'}).click();
    const nodeCount = await page.locator('[data-testid^="node-anchor-"]').count();
    expect(nodeCount).toBeGreaterThanOrEqual(2);
    expect(nodeCount).toBeLessThanOrEqual(14);
    await page.keyboard.press('v');

    // 4. Focused Shape Builder: create 2 overlapping rectangles + 1 extra rectangle, select 2, enter Shape Builder
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');

    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const sbDrawBox = (await page.locator('svg.cursor-crosshair').first().boundingBox())!;

    await page.mouse.move(sbDrawBox.x + 120, sbDrawBox.y + 120);
    await page.mouse.down();
    await page.mouse.move(sbDrawBox.x + 260, sbDrawBox.y + 240, {steps: 4});
    await page.mouse.up();

    await page.mouse.move(sbDrawBox.x + 200, sbDrawBox.y + 150);
    await page.mouse.down();
    await page.mouse.move(sbDrawBox.x + 340, sbDrawBox.y + 270, {steps: 4});
    await page.mouse.up();

    await page.keyboard.press('v');
    await page.keyboard.press('Control+a');
    await page.getByTitle(/Shape Builder Tool/i).click();

    const sbOverlay = page.getByTestId('shape-builder-overlay');
    await expect(sbOverlay).toBeVisible();
    await expect(page.getByTestId('sb-scope-toggle')).toContainText('Focused (2)');
    expect(await sbOverlay.locator('[data-sb-region]').count()).toBe(3);

    await page.getByTestId('sb-divide-all').click();
    await page.keyboard.press('v');
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (3)')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('provides ergonomic mobile portrait UX, removes floating canvas metadata pill, and prevents horizontal overflow across workspaces', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({width: 390, height: 844});
    await page.goto('/');

    // 1. Dashboard fits 390px cleanly with zero horizontal overflow & shows bottom quick nav
    const checkNoOverflow = async () => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);
    };

    await checkNoOverflow();
    await expect(page.getByRole('navigation', {name: 'Mobile quick navigation'})).toBeVisible();

    // 2. Navigate to Design Canvas -> bottom quick nav hides to give full editor height
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();
    await checkNoOverflow();
    await expect(page.getByRole('navigation', {name: 'Mobile quick navigation'})).toHaveCount(0);

    // Verify disturbing floating canvas metadata pill (`Page 1 · 1080 × 1528px`) is completely removed
    const canvasViewport = page.getByTestId('infinite-canvas-viewport');
    await expect(canvasViewport.locator('text=/1080 × 1528px|1280 × 720px/')).toHaveCount(0);

    // Minimap starts collapsed on mobile (<640px)
    await expect(page.getByTestId('canvas-minimap')).toHaveCount(0);
    await expect(page.getByRole('button', {name: /Minimap/i})).toBeVisible();

    // Props, Layers, Save, Export are immediately visible without off-screen clipping
    const propsBtn = page.getByTestId('tablet-props-toggle');
    const layersBtn = page.getByTestId('tablet-layers-toggle');
    await expect(propsBtn).toBeVisible();
    await expect(layersBtn).toBeVisible();
    await expect(page.getByRole('button', {name: 'Save', exact: true})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Export', exact: true})).toBeVisible();

    const pBox = (await propsBtn.boundingBox())!;
    expect(pBox.x + pBox.width).toBeLessThanOrEqual(390);

    // Props opens as a bottom sheet on <640px mobile
    await propsBtn.click();
    const inspectorDrawer = page.getByTestId('canvas-inspector-drawer');
    await expect(inspectorDrawer).toBeVisible();
    const drawerBox = (await inspectorDrawer.boundingBox())!;
    expect(drawerBox.y).toBeGreaterThan(220);
    expect(drawerBox.width).toBeGreaterThanOrEqual(360);
    await page.getByRole('button', {name: 'Close inspector drawer'}).click();
    await expect(inspectorDrawer).toHaveCount(0);

    // 3. Presentation Studio on mobile
    await page.getByRole('button', {name: 'Open menu'}).click();
    await page.getByRole('button', {name: /Presentation Studio/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Presentation Studio'})).toBeVisible();
    await checkNoOverflow();
    await page.getByTestId('tablet-format-toggle').click();
    const slideDrawer = page.getByTestId('slide-inspector-drawer');
    await expect(slideDrawer).toBeVisible();
    const sBox = (await slideDrawer.boundingBox())!;
    expect(sBox.y).toBeGreaterThan(220);

    // 4. Utility workspaces render cleanly with zero horizontal overflow at 390px
    for (const label of ['Color Lab', 'Gradient Studio', 'Typography Lab', 'Mockup Studio', 'Brand Kit & Tokens', 'Templates & Bulk']) {
      await page.getByRole('button', {name: 'Open menu'}).click();
      await page.getByRole('button', {name: new RegExp(label, 'i')}).first().click();
      await checkNoOverflow();
    }

    // 5. Mobile landscape check
    await page.setViewportSize({width: 844, height: 390});
    await checkNoOverflow();

    expect(errors).toEqual([]);
  });

  test('executes clean Booleans on corner-rounded shapes, multi-corner canvas drag, and direct Shape Builder result selection', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // 1. Multi-corner select & drag directly on canvas (without Inspector number entry)
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    const dBox = (await drawOverlay.boundingBox())!;

    await page.mouse.move(dBox.x + 110, dBox.y + 110);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 330, dBox.y + 270, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    // Click corner 0, toggle on-canvas Multi-Select, click corner 2 -> drag handle 0 inward
    const h0 = page.getByTestId('live-corner-handle-0');
    const h2 = page.getByTestId('live-corner-handle-2');
    const h0Box = (await h0.boundingBox())!;
    await page.mouse.click(h0Box.x + h0Box.width / 2, h0Box.y + h0Box.height / 2);

    const cornerHud = page.getByTestId('canvas-corner-hud');
    await expect(cornerHud).toBeVisible();
    await page.getByTestId('corner-multiselect-toggle').click();
    const h2Box = (await h2.boundingBox())!;
    await page.mouse.click(h2Box.x + h2Box.width / 2, h2Box.y + h2Box.height / 2);

    await expect(h0).toHaveAttribute('data-corner-selected', 'true');
    await expect(h2).toHaveAttribute('data-corner-selected', 'true');
    await expect(page.getByTestId('live-corner-handle-1')).toHaveAttribute('data-corner-selected', 'false');

    // Drag handle 0 inward along diagonal (+24, +24)
    const h0DragBox = (await h0.boundingBox())!;
    const h0cx = h0DragBox.x + h0DragBox.width / 2;
    const h0cy = h0DragBox.y + h0DragBox.height / 2;
    await page.mouse.move(h0cx, h0cy);
    await page.mouse.down();
    await page.mouse.move(h0cx + 22, h0cy + 22, {steps: 5});
    await page.mouse.up();

    const cornerPanel = page.getByTestId('corner-radius-panel');
    const tlVal = Number(await cornerPanel.getByLabel('Top-Left corner radius').inputValue());
    const trVal = Number(await cornerPanel.getByLabel('Top-Right corner radius').inputValue());
    const brVal = Number(await cornerPanel.getByLabel('Bottom-Right corner radius').inputValue());
    const blVal = Number(await cornerPanel.getByLabel('Bottom-Left corner radius').inputValue());
    expect(tlVal).toBeGreaterThan(20);
    expect(brVal).toBe(tlVal);
    expect(trVal).toBe(16);
    expect(blVal).toBe(16);

    // 2. Booleans on corner-rounded shapes: draw a second rounded Rectangle overlapping and Union -> clean curved result
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const d2Box = (await page.locator('svg.cursor-crosshair').first().boundingBox())!;
    await page.mouse.move(d2Box.x + 210, d2Box.y + 150);
    await page.mouse.down();
    await page.mouse.move(d2Box.x + 410, d2Box.y + 300, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    await page.keyboard.press('Control+a');
    await page.getByTestId('boolean-ops-panel').getByRole('button', {name: 'union'}).click();
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (1)')).toBeVisible();

    await page.getByRole('button', {name: 'Props', exact: true}).click();
    await page.getByRole('button', {name: 'Direct Node Selection Tool'}).click();
    const unionNodes = await page.locator('[data-testid^="node-anchor-"]').count();
    expect(unionNodes).toBeGreaterThanOrEqual(4);
    expect(unionNodes).toBeLessThanOrEqual(28);
    await page.keyboard.press('v');

    // Rounded-corner subtract against another rounded shape also yields clean curved path
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const d3Box = (await page.locator('svg.cursor-crosshair').first().boundingBox())!;
    await page.mouse.move(d3Box.x + 250, d3Box.y + 180);
    await page.mouse.down();
    await page.mouse.move(d3Box.x + 420, d3Box.y + 320, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    await page.keyboard.press('Control+a');
    await page.getByTestId('boolean-ops-panel').getByRole('button', {name: 'subtract'}).click();
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (1)')).toBeVisible();
    await page.getByRole('button', {name: 'Props', exact: true}).click();

    // 3. Shape Builder: nested/surrounded created shape is stacked on top & directly clickable without moving surrounding shapes
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');

    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const sbBox = (await page.locator('svg.cursor-crosshair').first().boundingBox())!;

    // Outer frame rectangle
    await page.mouse.move(sbBox.x + 120, sbBox.y + 100);
    await page.mouse.down();
    await page.mouse.move(sbBox.x + 360, sbBox.y + 300, {steps: 4});
    await page.mouse.up();
    const outerW = Number(await page.getByLabel('Object width', {exact: true}).inputValue());

    // Inner rectangle completely enclosed inside outer rectangle
    await page.mouse.move(sbBox.x + 180, sbBox.y + 150);
    await page.mouse.down();
    await page.mouse.move(sbBox.x + 300, sbBox.y + 250, {steps: 4});
    await page.mouse.up();
    const innerW = Number(await page.getByLabel('Object width', {exact: true}).inputValue());
    expect(outerW).toBeGreaterThan(innerW * 1.5);

    await page.keyboard.press('v');
    await page.keyboard.press('Control+a');
    await page.getByTitle(/Shape Builder Tool/i).click();

    const sbOverlay = page.getByTestId('shape-builder-overlay');
    await expect(sbOverlay).toBeVisible();

    // Click inside the inner region via Shape Builder overlay
    await page.mouse.move(sbBox.x + 240, sbBox.y + 200);
    await page.mouse.down();
    await page.mouse.up();

    // Switch back to Select tool, deselect on empty canvas, and click center of inner created shape
    await page.keyboard.press('v');
    await page.mouse.click(sbBox.x + 40, sbBox.y + 40);

    const vpBox = (await page.getByTestId('infinite-canvas-viewport').boundingBox())!;
    await page.mouse.click(vpBox.x + 240, vpBox.y + 200);

    // Selected object must be the newly created inner Shape Merge (matching innerW, NOT outerW)
    const selectedW = Number(await page.getByLabel('Object width', {exact: true}).inputValue());
    expect(Math.abs(selectedW - innerW)).toBeLessThanOrEqual(20);
    expect(selectedW).toBeLessThan(outerW * 0.75);

    // Verify Layers panel lists Shape Merge on top (above Shape Piece)
    await page.getByRole('button', {name: 'Layers'}).click();
    await expect(page.getByText('Layers (2)')).toBeVisible();
    await expect(page.getByText(/Shape Merge/i)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('keeps pre-existing corners selectable and editable after modifying a vector (Convert to Path, node drag, and direct node mode)', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', {name: /Design Canvas/i}).first().click();
    await expect(page.getByRole('heading', {name: 'Design Canvas'})).toBeVisible();

    // 1. Draw a Rectangle (default corner radius 16 -> 4 selectable corners)
    await page.getByRole('button', {name: 'Shapes, Lines & Arrows'}).click();
    await page.getByTitle('Add Rectangle').click();
    const drawOverlay = page.locator('svg.cursor-crosshair').first();
    const dBox = (await drawOverlay.boundingBox())!;

    await page.mouse.move(dBox.x + 120, dBox.y + 110);
    await page.mouse.down();
    await page.mouse.move(dBox.x + 340, dBox.y + 270, {steps: 4});
    await page.mouse.up();
    await page.keyboard.press('v');

    await expect(page.getByTestId('live-corner-handle-0')).toBeVisible();
    await expect(page.getByTestId('live-corner-handle-3')).toBeVisible();

    // 2. Modify the vector: Convert to Path (enters Direct Edit Nodes on Canvas) & drag anchor 0
    await page.getByRole('button', {name: 'Convert to Path'}).click();
    await expect(page.getByTestId('direct-node-overlay')).toBeVisible();

    const a0Box = (await page.getByTestId('node-anchor-0-0').boundingBox())!;
    await page.mouse.move(a0Box.x + a0Box.width / 2, a0Box.y + a0Box.height / 2);
    await page.mouse.down();
    await page.mouse.move(a0Box.x - 18, a0Box.y - 12, {steps: 4});
    await page.mouse.up();

    // 3. Even DURING node edit mode AND AFTER modifying anchor, pre-existing corners stay selectable!
    const h0 = page.getByTestId('live-corner-handle-0');
    const h2 = page.getByTestId('live-corner-handle-2');
    await expect(h0).toBeVisible();
    await expect(h2).toBeVisible();

    const h2Box = (await h2.boundingBox())!;
    await page.mouse.click(h2Box.x + h2Box.width / 2, h2Box.y + h2Box.height / 2);
    await expect(h2).toHaveAttribute('data-corner-selected', 'true');

    // Exit Direct Edit Nodes and confirm corners remain visible, multi-selectable, and draggable
    await page.getByRole('button', {name: 'Done Editing Canvas Nodes'}).click();
    await expect(page.getByTestId('direct-node-overlay')).toHaveCount(0);
    await expect(h2).toHaveAttribute('data-corner-selected', 'true');

    await page.getByTestId('corner-multiselect-toggle').click();
    const h0AfterBox = (await h0.boundingBox())!;
    await page.mouse.click(h0AfterBox.x + h0AfterBox.width / 2, h0AfterBox.y + h0AfterBox.height / 2);
    await expect(h0).toHaveAttribute('data-corner-selected', 'true');
    await expect(h2).toHaveAttribute('data-corner-selected', 'true');

    // Drag corner 2 inward and verify radius changes in Inspector
    const h2Drag = (await h2.boundingBox())!;
    const h2cx = h2Drag.x + h2Drag.width / 2;
    const h2cy = h2Drag.y + h2Drag.height / 2;
    await page.mouse.move(h2cx, h2cy);
    await page.mouse.down();
    await page.mouse.move(h2cx - 18, h2cy - 18, {steps: 5});
    await page.mouse.up();

    const cornerPanel = page.getByTestId('corner-radius-panel');
    await expect(cornerPanel).toBeVisible();
    const selectedRadius = Number(
      await cornerPanel.getByLabel('Selected corners radius', {exact: true}).inputValue()
    );
    expect(selectedRadius).toBeGreaterThan(10);

    expect(errors).toEqual([]);
  });
});



