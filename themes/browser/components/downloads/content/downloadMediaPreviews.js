/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* exported DownloadMediaPreviews */

// Scoped to about:downloads. Never request a download's original network URL.
class DownloadMediaPreviews {
  #items = new WeakMap();
  #visible = new Set();
  #pending = new Set();
  #decoding = 0;
  #observer;
  #hover = null;

  constructor(list) {
    this.#observer = new IntersectionObserver(entries => {
      for (let { target: card, isIntersecting } of entries) {
        let item = this.#items.get(card);
        if (!item) {
          continue;
        }
        if (isIntersecting) {
          this.#visible.add(item);
          this.#queue(item);
        } else {
          this.#visible.delete(item);
          this.#release(item);
        }
      }
    }, { root: list });

    list.addEventListener("pointerover", event => this.#point(event));
    list.addEventListener("pointermove", event => this.#point(event));
    list.addEventListener("pointerout", event => {
      if (this.#hover && !this.#hover.item.card.contains(event.relatedTarget)) {
        this.#stop();
      }
    });
    list.addEventListener("pointercancel", () => this.#stop());
    document.addEventListener("visibilitychange", () => {
      for (let item of this.#visible) {
        if (document.hidden) {
          this.#release(item);
        } else {
          this.#queue(item);
        }
      }
    });
    window.addEventListener("unload", () => {
      this.#observer.disconnect();
      for (let item of this.#visible) {
        this.#release(item);
      }
      this.#visible.clear();
    }, { once: true });
  }

  update(card, download) {
    let path = download.target?.path;
    if (!path || !download.succeeded || download.deleted || download.error ||
        !download.target.exists || download.hasPartialData) {
      this.remove(card);
      return;
    }
    if (this.#items.get(card)?.path === path) {
      return;
    }
    this.remove(card);
    let type = download.contentType || "";
    let video = /\.(mp4|m4v|webm|mov|mkv|ogv|avi|mpeg|mpg|3gp)$/i.test(path);
    let image = /\.(jpe?g|jfif|png|apng|webp|gif|avif|bmp|ico|svg|jxl|heic|heif)$/i.test(path);
    if (!video && !image) {
      video = /^video\//i.test(type);
      if (!video && !/^image\//i.test(type)) {
        return;
      }
    }
    this.#items.set(card, { card, path, video });
    this.#observer.observe(card);
  }

  remove(card) {
    let item = this.#items.get(card);
    if (item) {
      this.#observer.unobserve(card);
      this.#items.delete(card);
      this.#visible.delete(item);
      this.#release(item);
    }
  }

  #release(item) {
    this.#pending.delete(item);
    if (this.#hover?.item === item) {
      this.#stop();
    }
    item.load?.image?.removeAttribute("src");
    item.load?.cancel?.();
    item.load = null;
    item.canvas?.remove();
    item.canvas = null;
  }

  #queue(item) {
    if (!document.hidden && !item.canvas && !item.load) {
      this.#pending.add(item);
      this.#pump();
    }
  }

  // Limit concurrent thumbnail decodes. Only small canvas snapshots survive.
  #pump() {
    while (this.#decoding < 2 && this.#pending.size) {
      let item = this.#pending.values().next().value;
      this.#pending.delete(item);
      this.#decoding++;
      let load = (item.load = {});
      this.#loadThumbnail(item, load).finally(() => {
        if (item.load === load) {
          item.load = null;
        }
        this.#decoding--;
        this.#pump();
      });
    }
  }

  async #loadThumbnail(item, load) {
    let url;
    try {
      let file = await File.createFromFileName(item.path);
      if (item.load !== load) {
        return;
      }
      url = URL.createObjectURL(file);
      if (item.video) {
        await this.#loadPoster(item, load, url);
        return;
      }
      let image = (load.image = new Image());
      image.src = url;
      await image.decode();
      if (item.load === load) {
        this.#draw(item, image, image.naturalWidth, image.naturalHeight);
      }
    } catch {
      // Keep the Material icon for missing files and unsupported codecs.
    } finally {
      if (url) {
        URL.revokeObjectURL(url);
      }
    }
  }

  #createVideo() {
    let video = document.createElementNS("http://www.w3.org/1999/xhtml", "video");
    video.muted = true;
    video.preload = "auto";
    return video;
  }

  #disposeVideo(video) {
    video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null;
    video.removeAttribute("src");
    video.load();
  }

  async #loadPoster(item, load, url) {
    let video = this.#createVideo();
    let { promise, resolve } = Promise.withResolvers();
    // A stalled decoder must not hold up the rest of the visible cards.
    let timeout = setTimeout(() => resolve(false), 8000);
    try {
      load.cancel = video.onerror = () => resolve(false);
      video.onloadedmetadata = () => {
        if (!video.videoWidth) {
          resolve(false);
          return;
        }
        // Skip the opening fade while staying near the start of long clips.
        if (Number.isFinite(video.duration) && video.duration > 0) {
          video.currentTime = Math.min(5, video.duration * 0.1);
        }
      };
      video.onloadeddata = video.onseeked = () => {
        if (!video.seeking && video.readyState >= 2) {
          resolve(true);
        }
      };
      video.src = url;
      if ((await promise) && item.load === load) {
        this.#draw(item, video, video.videoWidth, video.videoHeight);
      }
    } finally {
      clearTimeout(timeout);
      this.#disposeVideo(video);
    }
  }

  #draw(item, source, width, height, target = item) {
    let side = Math.min(width, height);
    if (!side) {
      return;
    }
    let canvas = target.canvas;
    if (!canvas) {
      canvas = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
      canvas.className = "downloadMediaPreview";
      canvas.setAttribute("aria-hidden", "true");
      canvas.width = canvas.height = Math.ceil(40 * window.devicePixelRatio);
    }
    let ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, (width - side) / 2, (height - side) / 2, side, side,
                  0, 0, canvas.width, canvas.height);
    if (!target.canvas) {
      target.canvas = canvas;
      this.#showFrame(item);
    }
  }

  // A poster can finish decoding while the pointer is already scrubbing.
  #showFrame(item) {
    let hover = this.#hover?.item === item ? this.#hover.canvas : null;
    let frame = hover || item.canvas;
    let current = item.card.querySelector(".downloadMediaPreview");
    if (current !== frame) {
      current?.remove();
      if (frame) {
        item.card.querySelector(".downloadTypeIcon").before(frame);
      }
    }
  }

  #point(event) {
    if (event.pointerType === "touch" || event.buttons) {
      return;
    }
    let card = event.target.closest("richlistitem");
    let item = this.#items.get(card);
    if (!item?.video || item.scrubFailed || !this.#visible.has(item) || document.hidden) {
      return;
    }
    if (this.#hover?.item !== item) {
      this.#stop();
      this.#hover = { item, ratio: 0, frame: 0 };
      this.#openVideo(this.#hover);
    }
    let hover = this.#hover;
    hover.x = event.clientX;
    if (!hover.frame) {
      hover.frame = requestAnimationFrame(() => {
        hover.frame = 0;
        let { left, width } = card.getBoundingClientRect();
        if (!width) {
          this.#stop();
          return;
        }
        hover.ratio = Math.max(0, Math.min(1, (hover.x - left) / width));
        this.#seek(hover);
      });
    }
  }

  async #openVideo(hover) {
    try {
      let file = await File.createFromFileName(hover.item.path);
      if (this.#hover !== hover) {
        return;
      }
      let video = (hover.video = this.#createVideo());
      video.onloadedmetadata = () => this.#seek(hover);
      video.onloadeddata = video.onseeked = () => {
        if (this.#hover !== hover || video.seeking || video.readyState < 2) {
          return;
        }
        this.#draw(hover.item, video, video.videoWidth, video.videoHeight, hover);
        this.#seek(hover);
      };
      video.onerror = () => this.#fail(hover);
      hover.url = URL.createObjectURL(file);
      video.src = hover.url;
    } catch {
      this.#fail(hover);
    }
  }

  // Coalesce pointer moves while the decoder is seeking. After each frame
  // arrives, jump directly to the newest requested position.
  #seek(hover) {
    let video = hover.video;
    if (this.#hover !== hover || !video || video.seeking || !video.readyState) {
      return;
    }
    if (!Number.isFinite(video.duration) || !video.duration || !video.videoWidth) {
      this.#fail(hover);
      return;
    }
    let time = hover.ratio * Math.max(0, video.duration - 0.001);
    if (hover.requested !== time) {
      hover.requested = time;
      video.currentTime = time;
    }
  }

  #fail(hover) {
    if (this.#hover === hover) {
      this.#stop();
      // Avoid reopening an invalid file on every pointer move.
      hover.item.scrubFailed = true;
    }
  }

  #stop() {
    let hover = this.#hover;
    if (!hover) {
      return;
    }
    this.#hover = null;
    cancelAnimationFrame(hover.frame);
    let { item, video, url } = hover;
    if (video) {
      this.#disposeVideo(video);
    }
    if (url) {
      URL.revokeObjectURL(url);
    }
    this.#showFrame(item);
  }
}
