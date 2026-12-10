cask "tasteful-browser" do
  arch arm: "arm64", intel: "x86_64"

  version "162.0-1"
  sha256 arm:   :no_check,
         intel: :no_check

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
