## Tasteful Browser preferences

# Sidebar
pane-librewolf-title2 = Tasteful Browser
  .title = Tasteful Browser
category-librewolf =
    .tooltiptext = about:config changes, logically grouped and easily accessible
# Main content
librewolf-header = Tasteful Browser Preferences
librewolf-warning-title = Heads up!
librewolf-warning-description = We carefully choose default settings to focus on privacy and security. When changing these settings, read the descriptions to understand the implications of those changes.
# Page Layout
librewolf-general-heading2 =
    .label = Browser Behavior
librewolf-extension-update-checkbox2 =
    .label = Update add-ons automatically
    .description = Keep extensions up to date without manual intervention. A good choice for your security.
librewolf-sync-checkbox2 =
    .label = Enable Firefox Sync
    .description = Sync your data with other browsers. Requires restart.
librewolf-autocopy-checkbox2 =
    .label = Enable middle click paste
    .description = Select some text to copy it, then paste it with a middle-mouse click.
librewolf-styling-checkbox2 =
    .label = Allow userChrome.css customization
    .description = Enable this if you want to customize the UI with a manually loaded theme.
librewolf-nova-checkbox2 =
    .label = Enable the Nova redesign
librewolf-network-heading2 =
    .label = Networking
librewolf-ipv6-checkbox2 =
    .label = Enable IPv6
    .description = Allow { -brand-short-name } to connect using IPv6.
librewolf-privacy-heading2 =
    .label = Privacy
librewolf-xorigin-ref-checkbox2 =
    .label = Limit cross-origin referrers
    .description = Send a referrer only on same-origin.
librewolf-broken-heading2 =
    .label = Fingerprinting
librewolf-jit-checkbox2 =
    .label = Disable JavaScript JIT by default
    .description = This disables JIT execution by default to reduce the attack surface, while allowing it on a per-site basis.
librewolf-webgl-checkbox2 =
    .label = Always allow WebGL
    .description = This will always allow WebGL without requiring permission.
librewolf-webgl-prompt-checkbox2 =
    .label = Hide the WebGL per-site popup
    .description = This hides the popup that appears when a site tries to create a WebGL context. You can still manually bring up the prompt by clicking the icon in the searchbar.
librewolf-rfp-checkbox2 =
    .label = Enable ResistFingerprinting
    .description = Enables all available fingerprint mitigations, but can cause some websites to function improperly.
librewolf-letterboxing-checkbox2 =
    .label = Enable letterboxing
    .description = Letterboxing applies margins around your windows, in order to return a limited set of rounded resolutions.
librewolf-security-heading2 =
    .label = Security
librewolf-ocsp-checkbox =
    .label = Enforce OCSP hard-fail
librewolf-goog-safe-checkbox =
    .label = Enable Google Safe Browsing
librewolf-goog-safe-download-checkbox =
    .label = Scan downloads
# In-depth descriptions
librewolf-ocsp-description = Prevent connecting to a website if the OCSP check cannot be performed.
librewolf-ocsp-warning1 = This increases security, but it will cause breakage when an OCSP server is down.
librewolf-goog-safe-description = If you are worried about malware and phishing, consider enabling it.
librewolf-goog-safe-warning1 = Disabled over censorship concerns but recommended for less advanced users. All the checks happen locally.
librewolf-goog-safe-download-description = Allow Safe Browsing to scan your downloads to identify suspicious files.
librewolf-goog-safe-download-warning1 = All the checks happen locally.
# Footer
librewolf-footer = Useful links
librewolf-config-link = All advanced settings (about:config)
librewolf-open-profile = Open user profile directory

## Privacy & Security preferences

content-blocking-section-top-level-description = Tasteful Browser supports - and it enables by default - Enhanced Tracking Protection in Strict mode. This is one of the most important settings in the browser, as it provides state partitioning, strict blocking lists and other neat privacy features. We do not recommend changing to other modes.

librewolf-etp =
    .label = Enhanced Tracking Protection
    .description = Tasteful Browser supports - and it enables by default - Enhanced Tracking Protection in Strict mode. This is one of the most important settings in the browser, as it provides state partitioning, strict blocking lists and other neat privacy features. We do not recommend changing to other modes.

librewolf-swap-settings = Swap settings design
    .title = Swap settings design
    
librewolf-mouse-heading2 =
    .label = Mouse behavior

librewolf-h264 =
    .label = Enable the OpenH264 plugin
    .description = Required for screen sharing on some websites, such as Discord.

## Permissions

# (This label matches Fenix's preference_phone_feature_media_key_system_access string:
# https://searchfox.org/firefox-main/rev/e28b34ab/mobile/android/fenix/app/src/main/res/values/strings.xml#2117)
permissions-eme2 =
    .label = DRM-controlled content

permissions-webgl2 =
    .label = WebGL

permissions-canvas2 =
    .label = Canvas extraction

permissions-jit2 =
    .label = JavaScript JIT

## General
librewolf-rfp-warning =
    .message = This feature is disabled because ResistFingerprinting is enabled. This means Tasteful Browser will force web content to display in a light theme.

# Home and startup

librewolf-is-default-browser-2 =
    .message = { -brand-short-name } is set as your default browser.

librewolf-is-not-default-browser-2 =
    .message = { -brand-short-name } isn't set as your default browser.

# Updates
update-application-disabled-choose-2 =
    .label = Disable the updater
    .accesskey = D

update-application-updates-disabled =
    .message = The built-in updater has been disabled. Updates must be managed manually or through an external update mechanism.

## AI control

pane-ai-control-title = AI control
  .title = AI control
preferences-ai-control-header =
    .heading = AI control
    .description = Let external AI agents control pages in { -brand-short-name } over localhost, or keep AI features completely off.

ai-master-toggle =
    .label = Enable AI control
    .description = Turns on the top-bar AI control icon and local MCP, WebDriver BiDi, and Marionette agent connections. Turning this off disconnects any active AI agent and hides all AI UI.

ai-master-disabled-notice =
    .message = AI control is disabled. The top-bar AI button and local agent connections are hidden and turned off. Flip the switch above anytime if you change your mind.

ai-control-agents-heading =
    .label = Local agent session & toolbar

ai-control-status-stopped =
    .message = AI control is off.
ai-control-status-running =
    .message = Listening on localhost. WebDriver BiDi is on port { $bidiPort }, and Marionette is on port { $marionettePort }.
ai-control-status-connected =
    .message = An AI agent is connected. WebDriver BiDi is on port { $bidiPort }, and Marionette is on port { $marionettePort }.
ai-control-status-error =
    .message = AI control failed to start. { $error }

ai-control-session-toggle =
    .label = Run AI control in this session

ai-control-feature-enabled =
    .label = Enable AI control for this profile
    .description = Turning this off disconnects any active AI agent.

ai-control-autostart =
    .label = Start AI control when { -brand-short-name } launches

ai-control-toolbar-button =
    .label = Show the AI control icon in the toolbar

ai-control-safety-heading =
    .label = Safety and visibility

ai-control-prompt-checkbox =
    .label = Ask before an AI agent connects

ai-control-banner-checkbox =
    .label = Show a warning banner while AI control is listening

ai-control-connection-banner-checkbox =
    .label = Show a banner with a Disconnect button while an AI agent is connected

ai-control-protocols-heading =
    .label = Protocols and ports

ai-control-experimental-bidi-checkbox =
    .label = Enable experimental WebDriver BiDi commands and events

ai-control-bidi-port-input =
    .label = WebDriver BiDi port
    .description = The default is 9222. Enter 0 to let the system choose a port. Changes apply when AI control restarts.

ai-control-marionette-port-input =
    .label = Marionette port
    .description = The default is 2828. Enter 0 to let the system choose a port. Changes apply when AI control restarts.

ai-control-connect-heading =
    .label = Connect AI agents

ai-control-connect-mcp-item =
    .label = MCP server

ai-control-connect-bidi-item =
    .label = WebDriver BiDi endpoint
    .description = { $url }

ai-control-connect-marionette-item =
    .label = Marionette endpoint
    .description = { $address }

ai-control-copy-command-button =
    .label = Copy command

ai-control-copy-button =
    .label = Copy

ai-control-copied-button =
    .label = Copied

## Browser Layout

tasteful-layout-heading =
    .label = Layout

tasteful-layout-classic =
    .label = Classic

tasteful-layout-dynamic =
    .label = Dynamic

tasteful-layout-compact =
    .label = Compact

## Parallel & Resumable Downloads

tasteful-downloads-parallel-enabled =
    .label = Enable parallel segmented downloads
    .description = Split large downloads across multiple connections with dynamic work-stealing for maximum speed.

tasteful-downloads-parallel-connections =
    .label = Parallel connections per download

tasteful-downloads-connections-4 =
    .label = 4 connections

tasteful-downloads-connections-6 =
    .label = 6 connections

tasteful-downloads-connections-8 =
    .label = 8 connections (Recommended)

tasteful-downloads-connections-12 =
    .label = 12 connections

tasteful-downloads-connections-16 =
    .label = 16 connections

tasteful-downloads-auto-retry =
    .label = Automatically resume after connection drops or stalls
    .description = Retries dropped segments with backoff and waits automatically while offline.

tasteful-downloads-keep-partial =
    .label = Keep partial data when canceling downloads
    .description = Allows resuming canceled downloads or switching to another mirror link without losing progress.
