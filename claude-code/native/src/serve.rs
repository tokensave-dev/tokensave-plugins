//! Minimal `serve`: the project that owns the working directory, or none.
//!
//! Interim code. tokensave-mcp 0.1.1 has the MCP server but not the startup
//! that `tokensave serve` runs before it (project resolution and its
//! fallbacks, the server registry, the orphaned-parent watcher). Replace this
//! module with `tokensave_mcp::serve::run` once tokensave-dev/tokensave-mcp#8
//! ships; the README lists what this version leaves out.

use std::path::Path;
use std::sync::Arc;

use tokensave_mcp::config;
use tokensave_mcp::errors::Result;
use tokensave_mcp::mcp::{McpServer, McpTransport, StdioTransport};
use tokensave_mcp::tokensave::TokenSave;

use crate::constants::LOG_PREFIX;

/// Serves MCP over stdio until the client closes stdin or a signal arrives.
pub async fn run() -> Result<()> {
    tokensave_mcp::cancel::install_signal_handlers();
    let server = build_server().await;
    let (reader, writer) = StdioTransport::new().split();
    server.run_with_halves(reader, writer, None).await?;
    server.shutdown().await;
    Ok(())
}

/// Opens the index of the project that owns the working directory. Never
/// initializes or indexes a repository: without an index, the server starts
/// with no default project and every tool call must pass `graph_root`.
async fn build_server() -> Arc<McpServer> {
    let cwd = std::env::current_dir().ok();
    let root = cwd.as_deref().and_then(config::discover_project_root);
    let Some(root) = root else {
        eprintln!(
            "{LOG_PREFIX} no TokenSave index found for the working directory; serving with \
             no default project, so tool calls must pass graph_root"
        );
        return McpServer::new_without_project(Vec::new()).await;
    };
    match TokenSave::open(&root).await {
        Ok(cg) => {
            let scope_prefix = cwd
                .as_deref()
                .and_then(|cwd| scope_prefix(cwd, cg.project_root()));
            McpServer::new(cg, scope_prefix).await
        }
        Err(error) => {
            eprintln!(
                "{LOG_PREFIX} cannot open the TokenSave index at '{}': {error}; serving with \
                 no default project",
                root.display()
            );
            McpServer::new_without_project(Vec::new()).await
        }
    }
}

/// The working directory relative to the project root, when the server starts
/// in a subdirectory, so results default to that part of the project. The
/// same rule as `tokensave serve`.
fn scope_prefix(cwd: &Path, project_root: &Path) -> Option<String> {
    cwd.strip_prefix(project_root)
        .ok()
        .filter(|relative| !relative.as_os_str().is_empty())
        .map(|relative| relative.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::scope_prefix;
    use std::path::Path;

    #[test]
    fn scope_prefix_is_the_subdirectory_below_the_root() {
        let root = Path::new("/work/repo");
        let expected = Path::new("src").join("mcp");
        assert_eq!(
            scope_prefix(&root.join("src").join("mcp"), root),
            Some(expected.to_string_lossy().into_owned())
        );
    }

    #[test]
    fn scope_prefix_is_none_at_the_root_or_outside_it() {
        let root = Path::new("/work/repo");
        assert_eq!(scope_prefix(root, root), None);
        assert_eq!(scope_prefix(Path::new("/elsewhere"), root), None);
    }
}
