# The site's build on Cloudflare Pages: Jekyll and the plugins GitHub Pages builds
# with, at the versions of the github-pages gem (233), with its settings in
# _config.cloudflare.yml. Built with
#   bundle exec jekyll build --config _config.yml,_config.cloudflare.yml
# Left out: jekyll-github-metadata (it calls GitHub's API on every build) and the
# Primer theme, which only GitHub's own build needs. GitHub Pages ignores this file.
source "https://rubygems.org"

gem "jekyll", "3.10.0"
gem "kramdown", "2.4.0"
gem "kramdown-parser-gfm", "1.1.0"
gem "rouge", "3.30.0"
gem "liquid", "4.0.4"
gem "jekyll-sass-converter", "1.5.2"
gem "webrick", "1.9.2"

group :jekyll_plugins do
  gem "jekyll-redirect-from", "0.17.0"
  gem "jekyll-relative-links", "0.6.1"
  gem "jekyll-optional-front-matter", "0.3.2"
  gem "jekyll-readme-index", "0.3.0"
  gem "jekyll-default-layout", "0.1.5"
  gem "jekyll-titles-from-headings", "0.5.3"
end
