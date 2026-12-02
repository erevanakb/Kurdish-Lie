KURDISH DIGITAL LIBRARY - LOCAL IMAGE GUIDE

1. Put book cover images in this folder, then enter their relative path in the admin
   panel, for example: assets/images/my-book-cover.jpg. Or select an image from
   your laptop in the book form; it is resized before being saved.
2. Put Kurdish wallpaper/background images here too. Use the admin Background tab
   to enter the image path (or paste a public HTTPS image URL). To use a local
   wallpaper in the admin panel, select the file; the image is saved in this
   browser and included in data.js when you export.
3. Keep image files reasonably small for fast GitHub Pages loading. The admin
   upload accepts images up to 4 MB.
4. kurdish-pattern.svg is the default decorative background. You can replace it
   with another locally hosted image by changing the background.image value in
   js/data.js.

The site is static and needs no build step. After exporting data.js, replace
js/data.js in your GitHub repository and push the change to publish it.
