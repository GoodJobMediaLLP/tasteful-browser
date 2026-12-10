cask "tasteful-browser" do
  arch arm: "arm64", intel: "x86_64"

  version "162.0-1"
  sha256 arm:   "a456b5bae786329dd23965aa4b234eee54d646a5f4f95919b9194de13876c1d3",
         intel: "7a7a11e98b62d8016a610833646425e3fe43caa77c417f6c6a023341df24a384"

  url "https://github.com/GoodJobMediaLLP/tasteful-browser/releases/download/v162.0-1/tasteful-browser-macos-#{arch}.dmg"
  name "Tasteful Browser"
  desc "LibreWolf, made smooth for the modern internet"
  homepage "https://goodjob.media/tasteful-browser/"

  app "Tasteful Browser.app"

  caveats <<~EOS
    Tasteful Browser builds are currently unsigned. If macOS Gatekeeper blocks launch, run:
      xattr -cr "/Applications/Tasteful Browser.app"
  EOS

  zap trash: [
    "~/Library/Application Support/TastefulBrowser",
    "~/Library/Caches/TastefulBrowser",
    "~/Library/Preferences/org.tastefulbrowser.plist",
  ]
end
