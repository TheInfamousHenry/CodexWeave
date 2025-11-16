import React, { useState, useEffect } from 'react';
import { FileEdit, Zap, AlertCircle, CheckCircle2, Github, FolderOpen, Save, Trash2, Download, Upload, Home, Settings, LogOut, LogIn, User, GitCommit, GitBranch } from 'lucide-react';

// MongoDB Configuration
// For LOCAL development: Set USE_LOCAL_MONGODB to true
// For PRODUCTION: Set to false and use MongoDB Atlas Data API
const USE_LOCAL_MONGODB = true; // Change to false for production

const MONGODB_CONFIG = {
    // For MongoDB Atlas Data API (production)
    endpoint: 'YOUR_MONGODB_DATA_API_ENDPOINT',
    apiKey: 'YOUR_MONGODB_API_KEY',
    dataSource: 'Cluster0',

    // For local MongoDB (development)
    localUrl: 'http://localhost:3001/api', // Your Express backend URL

    database: 'smart_code_updater',
    collections: {
        users: 'users',
        projects: 'projects'
    }
};

export default function SmartCodeUpdater() {
    const [currentPage, setCurrentPage] = useState('login');
    const [user, setUser] = useState(null);
    const [projects, setProjects] = useState([]);
    const [currentProject, setCurrentProject] = useState(null);
    const [file, setFile] = useState('');
    const [currentFilePath, setCurrentFilePath] = useState('');
    const [instructions, setInstructions] = useState('');
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [aiLogs, setAiLogs] = useState([]);
    const [githubUrl, setGithubUrl] = useState('');
    const [githubToken, setGithubToken] = useState('');
    const [githubFiles, setGithubFiles] = useState([]);
    const [selectedFiles, setSelectedFiles] = useState([]);

    // Auth states
    const [loginEmail, setLoginEmail] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);

    // Git states
    const [commitMessage, setCommitMessage] = useState('');
    const [showCommitDialog, setShowCommitDialog] = useState(false);

    // Check for existing session on mount
    useEffect(() => {
        checkSession();
    }, []);

    // Load projects when user changes
    useEffect(() => {
        if (user) {
            loadProjects();
        }
    }, [user]);

    // MongoDB API Helper
    const mongoDBRequest = async (action, collection, data) => {
        if (USE_LOCAL_MONGODB) {
            // Use local Express API
            const response = await fetch(`${MONGODB_CONFIG.localUrl}/${collection}/${action}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data)
            });

            if (!response.ok) {
                throw new Error(`MongoDB request failed: ${response.statusText}`);
            }

            return await response.json();
        } else {
            // Use MongoDB Atlas Data API
            const response = await fetch(MONGODB_CONFIG.endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'api-key': MONGODB_CONFIG.apiKey
                },
                body: JSON.stringify({
                    dataSource: MONGODB_CONFIG.dataSource,
                    database: MONGODB_CONFIG.database,
                    collection: collection,
                    ...data
                })
            });

            if (!response.ok) {
                throw new Error(`MongoDB request failed: ${response.statusText}`);
            }

            return await response.json();
        }
    };

    const checkSession = () => {
        const sessionData = localStorage.getItem('user_session');
        if (sessionData) {
            const session = JSON.parse(sessionData);
            if (Date.now() - session.timestamp < 24 * 60 * 60 * 1000) {
                setUser(session.user);
                setCurrentPage('home');
            } else {
                localStorage.removeItem('user_session');
            }
        }
    };

    const handleAuth = async () => {
        if (!loginEmail || !loginPassword) {
            setError('Please enter email and password');
            return;
        }

        setLoading(true);
        setError('');

        try {
            if (isRegistering) {
                // Check if user exists
                const existingUser = await mongoDBRequest('findOne', MONGODB_CONFIG.collections.users, {
                    filter: { email: loginEmail }
                });

                if (existingUser.document) {
                    setError('User already exists. Please login instead.');
                    setLoading(false);
                    return;
                }

                // Create new user
                await mongoDBRequest('insertOne', MONGODB_CONFIG.collections.users, {
                    document: {
                        email: loginEmail,
                        password: loginPassword, // In production, hash this!
                        createdAt: new Date().toISOString()
                    }
                });

                const userData = { email: loginEmail, userId: loginEmail };
                localStorage.setItem('user_session', JSON.stringify({
                    user: userData,
                    timestamp: Date.now()
                }));

                setUser(userData);
                setCurrentPage('home');
                alert('Account created successfully!');
            } else {
                // Login
                const result = await mongoDBRequest('findOne', MONGODB_CONFIG.collections.users, {
                    filter: { email: loginEmail, password: loginPassword }
                });

                if (!result.document) {
                    setError('Invalid email or password');
                    setLoading(false);
                    return;
                }

                const userData = { email: loginEmail, userId: loginEmail };
                localStorage.setItem('user_session', JSON.stringify({
                    user: userData,
                    timestamp: Date.now()
                }));

                setUser(userData);
                setCurrentPage('home');
            }
        } catch (err) {
            setError(`Authentication error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('user_session');
        setUser(null);
        setCurrentPage('login');
        setProjects([]);
        setCurrentProject(null);
        setFile('');
    };

    const loadProjects = async () => {
        if (!user) return;

        try {
            const result = await mongoDBRequest('find', MONGODB_CONFIG.collections.projects, {
                filter: { owner: user.email }
            });

            setProjects(result.documents || []);
        } catch (err) {
            console.error('Error loading projects:', err);
            setError('Failed to load projects');
        }
    };

    const saveProject = async () => {
        if (!user) {
            setError('Please login to save projects');
            return;
        }

        if (!currentProject) {
            setError('No project to save');
            return;
        }

        setLoading(true);
        try {
            const projectData = {
                ...currentProject,
                lastModified: new Date().toISOString(),
                owner: user.email
            };

            if (currentProject._id) {
                // Update existing project
                await mongoDBRequest('updateOne', MONGODB_CONFIG.collections.projects, {
                    filter: { _id: { $oid: currentProject._id } },
                    update: { $set: projectData }
                });
            } else {
                // Insert new project
                const result = await mongoDBRequest('insertOne', MONGODB_CONFIG.collections.projects, {
                    document: projectData
                });
                projectData._id = result.insertedId;
            }

            setCurrentProject(projectData);
            await loadProjects();
            alert('Project saved successfully!');
        } catch (err) {
            setError(`Failed to save project: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const loadProject = (project) => {
        setCurrentProject(project);
        if (project.files && project.files.length > 0) {
            const activeFiles = project.files.filter(f =>
                project.activeFiles?.includes(f.path) || project.activeFiles === undefined
            );
            if (activeFiles.length > 0) {
                setFile(activeFiles[0].content);
                setCurrentFilePath(activeFiles[0].path);
            }
        }
        setCurrentPage('editor');
    };

    const deleteProject = async (projectId) => {
        if (!user) return;
        if (!confirm('Are you sure you want to delete this project?')) return;

        setLoading(true);
        try {
            await mongoDBRequest('deleteOne', MONGODB_CONFIG.collections.projects, {
                filter: { _id: { $oid: projectId } }
            });

            await loadProjects();
            if (currentProject?._id === projectId) {
                setCurrentProject(null);
                setFile('');
            }
        } catch (err) {
            setError(`Failed to delete project: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const createNewProject = () => {
        if (!user) {
            setError('Please login to create projects');
            return;
        }

        const name = prompt('Enter project name:');
        if (!name) return;

        setCurrentProject({
            name,
            owner: user.email,
            files: [],
            activeFiles: [],
            history: [],
            createdAt: new Date().toISOString()
        });
        setFile('');
        setCurrentPage('editor');
    };

    const fetchGithubFiles = async (url, token = '') => {
        setLoading(true);
        setError('');
        setGithubFiles([]);

        try {
            const urlParts = url.match(/github\.com\/([^\/]+)\/([^\/]+)(?:\/(?:tree|blob)\/([^\/]+)(?:\/(.+))?)?/);
            if (!urlParts) {
                throw new Error('Invalid GitHub URL format');
            }

            const [, owner, repo, branch = 'main', path = ''] = urlParts;

            const headers = {
                'Accept': 'application/vnd.github.v3+json'
            };
            if (token) {
                headers['Authorization'] = `token ${token}`;
            }

            const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
            const response = await fetch(apiUrl, { headers });

            if (!response.ok) {
                throw new Error(`GitHub API error: ${response.statusText}`);
            }

            const contents = await response.json();
            const allFiles = [];

            const fetchRecursive = async (items) => {
                for (const item of items) {
                    // Skip hidden files and directories
                    if (item.name.startsWith('.')) continue;

                    if (item.type === 'file') {
                        allFiles.push({
                            name: item.name,
                            path: item.path,
                            downloadUrl: item.download_url,
                            size: item.size
                        });
                    } else if (item.type === 'dir') {
                        try {
                            const dirResponse = await fetch(item.url, { headers });
                            if (dirResponse.ok) {
                                const dirContents = await dirResponse.json();
                                await fetchRecursive(dirContents);
                            }
                        } catch (err) {
                            console.error(`Failed to fetch directory ${item.path}:`, err);
                        }
                    }
                }
            };

            if (Array.isArray(contents)) {
                await fetchRecursive(contents);
            } else if (contents.type === 'file' && !contents.name.startsWith('.')) {
                allFiles.push({
                    name: contents.name,
                    path: contents.path,
                    downloadUrl: contents.download_url,
                    size: contents.size
                });
            }

            setGithubFiles(allFiles);
            setSelectedFiles(allFiles.map(f => f.path)); // Select all by default
        } catch (err) {
            setError(`Failed to fetch GitHub files: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const importSelectedFiles = async () => {
        if (selectedFiles.length === 0) {
            setError('Please select at least one file to import');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const headers = {};
            if (githubToken) {
                headers['Authorization'] = `token ${githubToken}`;
            }

            // Fetch content of all files
            const allFilesContent = await Promise.all(
                githubFiles.map(async (file) => {
                    try {
                        const response = await fetch(file.downloadUrl, { headers });
                        const content = await response.text();
                        return {
                            name: file.name,
                            path: file.path,
                            content,
                            selected: selectedFiles.includes(file.path)
                        };
                    } catch (err) {
                        console.error(`Failed to fetch ${file.path}:`, err);
                        return null;
                    }
                })
            );

            const validFiles = allFilesContent.filter(Boolean);

            // Extract repo name from URL
            const repoName = githubUrl.match(/github\.com\/[^\/]+\/([^\/]+)/)?.[1] || 'github-project';

            const projectData = {
                name: repoName,
                owner: user.email,
                githubUrl: githubUrl,
                githubToken: githubToken, // Store for git operations
                files: validFiles,
                activeFiles: validFiles.filter(f => f.selected).map(f => f.path),
                history: [],
                createdAt: new Date().toISOString()
            };

            // Save to MongoDB
            const result = await mongoDBRequest('insertOne', MONGODB_CONFIG.collections.projects, {
                document: projectData
            });

            projectData._id = result.insertedId;
            setCurrentProject(projectData);

            if (validFiles.length > 0) {
                const firstFile = validFiles.find(f => f.selected) || validFiles[0];
                setFile(firstFile.content);
                setCurrentFilePath(firstFile.path);
            }

            setCurrentPage('editor');
            setGithubFiles([]);
            setSelectedFiles([]);
            await loadProjects();
            alert(`Successfully imported ${repoName} with ${validFiles.length} files!`);
        } catch (err) {
            setError(`Failed to import files: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const toggleFileSelection = (filePath) => {
        setSelectedFiles(prev =>
            prev.includes(filePath)
                ? prev.filter(p => p !== filePath)
                : [...prev, filePath]
        );
    };

    const buildFileTree = (files) => {
        const tree = {};
        files.forEach(file => {
            const parts = file.path.split('/');
            let current = tree;
            parts.forEach((part, idx) => {
                if (idx === parts.length - 1) {
                    if (!current._files) current._files = [];
                    current._files.push(part);
                } else {
                    if (!current[part]) current[part] = {};
                    current = current[part];
                }
            });
        });

        const formatTree = (node, indent = '') => {
            let result = '';
            Object.keys(node).forEach(key => {
                if (key === '_files') {
                    node[key].forEach(file => {
                        result += `${indent}├── ${file}\n`;
                    });
                } else {
                    result += `${indent}├── ${key}/\n`;
                    result += formatTree(node[key], indent + '│   ');
                }
            });
            return result;
        };

        return formatTree(tree);
    };

    const handleGitCommit = async () => {
        if (!commitMessage.trim()) {
            setError('Please enter a commit message');
            return;
        }

        if (!currentProject?.githubUrl || !currentProject?.githubToken) {
            setError('GitHub credentials not found. Please re-import from GitHub.');
            return;
        }

        setLoading(true);
        setError('');

        try {
            // Parse GitHub URL to get owner and repo
            const urlParts = currentProject.githubUrl.match(/github\.com\/([^\/]+)\/([^\/]+)/);
            if (!urlParts) {
                throw new Error('Invalid GitHub URL');
            }

            const [, owner, repo] = urlParts;

            // Get current file content
            const currentFile = currentProject.files.find(f => f.path === currentFilePath);
            if (!currentFile) {
                throw new Error('Current file not found');
            }

            // GitHub API - Get file SHA
            const fileResponse = await fetch(
                `https://api.github.com/repos/${owner}/${repo}/contents/${currentFilePath}`,
                {
                    headers: {
                        'Authorization': `token ${currentProject.githubToken}`,
                        'Accept': 'application/vnd.github.v3+json'
                    }
                }
            );

            if (!fileResponse.ok) {
                throw new Error('Failed to fetch file from GitHub');
            }

            const fileData = await fileResponse.json();

            // Update file on GitHub
            const updateResponse = await fetch(
                `https://api.github.com/repos/${owner}/${repo}/contents/${currentFilePath}`,
                {
                    method: 'PUT',
                    headers: {
                        'Authorization': `token ${currentProject.githubToken}`,
                        'Accept': 'application/vnd.github.v3+json',
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        message: commitMessage,
                        content: btoa(unescape(encodeURIComponent(file))), // Base64 encode
                        sha: fileData.sha,
                        branch: 'main'
                    })
                }
            );

            if (!updateResponse.ok) {
                const errorData = await updateResponse.json();
                throw new Error(errorData.message || 'Failed to commit to GitHub');
            }

            setShowCommitDialog(false);
            setCommitMessage('');
            alert('Successfully committed and pushed to GitHub!');

            // Add to history
            if (currentProject) {
                const updatedProject = {
                    ...currentProject,
                    history: [
                        ...(currentProject.history || []),
                        {
                            timestamp: new Date().toISOString(),
                            filePath: currentFilePath,
                            action: 'git_commit',
                            message: commitMessage
                        }
                    ].slice(-20)
                };
                setCurrentProject(updatedProject);
                await saveProject();
            }
        } catch (err) {
            setError(`Git commit failed: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const analyzeAndUpdate = async () => {
        if (!file.trim() || !instructions.trim()) {
            setError('Please provide both a file and instructions');
            return;
        }

        setLoading(true);
        setError('');
        setResult(null);
        setAiLogs([]);

        try {
            let projectContext = '';

            if (currentProject?.files) {
                const fileTree = buildFileTree(currentProject.files);
                const fileList = currentProject.files
                    .map(f => `  - ${f.path} (${(f.content.length / 1024).toFixed(1)}KB)`)
                    .join('\n');

                projectContext = `

PROJECT STRUCTURE:
${fileTree}

AVAILABLE FILES IN PROJECT:
${fileList}

COMMANDS YOU CAN USE:
You can request to read any file for context by responding with:
{"action": "read_file", "path": "exact/path/to/file.js"}

You can read multiple files in sequence to understand the codebase before making changes.
After gathering sufficient context, provide your code update analysis.`;
            }

            let conversationHistory = [
                {
                    role: "user",
                    content: `You are a code analysis agent with access to a complete project. You can read any file in the project to understand context, dependencies, and implementation patterns before making changes.

CURRENT FILE BEING EDITED: ${currentFilePath || 'main file'}
\`\`\`
${file}
\`\`\`
${projectContext}

USER INSTRUCTIONS:
${instructions}

WORKFLOW:
1. If you need context from other files (imports, types, utilities, similar implementations), use the read_file command
2. You can read multiple files to fully understand the codebase
3. Once you have enough context, provide your code update analysis

RESPONSE FORMAT:
- To read a file: {"action": "read_file", "path": "path/to/file.js"}
- Final analysis: {"old_code": "...", "new_code": "...", "explanation": "...", "line_range": "..."}

The old_code must match the current file EXACTLY (character-for-character including whitespace).`
                }
            ];

            let maxIterations = 10;
            let iteration = 0;
            let filesRead = [];

            while (iteration < maxIterations) {
                iteration++;

                const analysisResponse = await fetch("https://api.anthropic.com/v1/messages", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: "claude-sonnet-4-20250514",
                        max_tokens: 2000,
                        messages: conversationHistory
                    })
                });

                const analysisData = await analysisResponse.json();
                const analysisText = analysisData.content
                    .filter(item => item.type === "text")
                    .map(item => item.text)
                    .join("");

                conversationHistory.push({
                    role: "assistant",
                    content: analysisText
                });

                try {
                    const response = JSON.parse(analysisText.trim());

                    if (response.action === "read_file" && response.path) {
                        const requestedFile = currentProject?.files?.find(f => f.path === response.path);

                        if (requestedFile) {
                            filesRead.push(response.path);
                            setAiLogs(prev => [...prev, `📖 Reading: ${response.path}`]);

                            conversationHistory.push({
                                role: "user",
                                content: `File: ${response.path}\n\`\`\`\n${requestedFile.content}\n\`\`\`\n\nFile loaded successfully. You can request more files or provide your code update analysis.`
                            });

                            continue;
                        } else {
                            setAiLogs(prev => [...prev, `❌ File not found: ${response.path}`]);
                            conversationHistory.push({
                                role: "user",
                                content: `Error: File "${response.path}" not found in project. Available files:\n${currentProject.files.map(f => f.path).join('\n')}\n\nPlease request a valid file or proceed with analysis.`
                            });
                            continue;
                        }
                    }

                    if (response.old_code && response.new_code) {
                        setAiLogs(prev => [...prev, `✅ Analysis complete. Read ${filesRead.length} file(s) for context.`]);

                        if (!file.includes(response.old_code)) {
                            setError('Could not find the exact code section to replace. The AI may have extracted it incorrectly.');
                            setLoading(false);
                            return;
                        }

                        const updatedFile = file.replace(response.old_code, response.new_code);

                        const originalTokens = Math.ceil(file.length / 4);
                        const updateTokens = Math.ceil((response.old_code.length + response.new_code.length) / 4);
                        const tokensSaved = originalTokens - updateTokens;
                        const percentSaved = Math.round((tokensSaved / originalTokens) * 100);

                        if (currentProject?.files) {
                            const updatedFiles = currentProject.files.map(f =>
                                f.path === currentFilePath ? { ...f, content: updatedFile } : f
                            );

                            const updatedProject = {
                                ...currentProject,
                                files: updatedFiles,
                                history: [
                                    ...(currentProject.history || []),
                                    {
                                        timestamp: new Date().toISOString(),
                                        filePath: currentFilePath,
                                        instruction: instructions,
                                        oldCode: response.old_code,
                                        newCode: response.new_code,
                                        filesAccessed: filesRead
                                    }
                                ].slice(-20)
                            };

                            setCurrentProject(updatedProject);
                        }

                        setResult({
                            oldCode: response.old_code,
                            newCode: response.new_code,
                            explanation: response.explanation,
                            lineRange: response.line_range,
                            updatedFile,
                            filesAccessed: filesRead,
                            stats: {
                                originalTokens,
                                updateTokens,
                                tokensSaved,
                                percentSaved
                            }
                        });

                        setFile(updatedFile);
                        break;
                    }
                } catch (parseError) {
                    if (analysisText.includes('"action"') || analysisText.includes('"old_code"')) {
                        setError(`AI response parsing error. Please try again.`);
                        break;
                    }
                    conversationHistory.push({
                        role: "user",
                        content: "Please respond with a valid JSON command or analysis."
                    });
                    continue;
                }
            }

            if (iteration >= maxIterations) {
                setError('Maximum iterations reached. AI may have requested too many files or got stuck.');
            }
        } catch (err) {
            setError(`Error: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const exportProject = () => {
        const dataStr = JSON.stringify(currentProject, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${currentProject.name}.json`;
        link.click();
    };

    const importProject = (event) => {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const project = JSON.parse(e.target.result);
                setCurrentProject(project);
                if (project.files && project.files.length > 0) {
                    setFile(project.files[0].content);
                    setCurrentFilePath(project.files[0].path);
                }
                setCurrentPage('editor');
            } catch (err) {
                setError('Failed to import project file');
            }
        };
        reader.readAsText(file);
    };

    const renderLogin = () => (
        <div className="max-w-md mx-auto">
            <div className="text-center mb-8">
                <div className="flex items-center justify-center gap-3 mb-4">
                    <Zap className="w-12 h-12 text-yellow-400" />
                    <h1 className="text-4xl font-bold text-white">Smart Code Updater</h1>
                </div>
                <p className="text-slate-300">AI-powered code modifications with MongoDB cloud storage</p>
            </div>

            <div className="bg-slate-800 rounded-xl p-8 shadow-xl">
                <h2 className="text-2xl font-bold text-white mb-6 text-center">
                    {isRegistering ? 'Create Account' : 'Login'}
                </h2>

                {error && (
                    <div className="bg-red-900/50 border border-red-500 rounded-lg p-3 mb-4">
                        <p className="text-red-200 text-sm">{error}</p>
                    </div>
                )}

                <div className="space-y-4">
                    <div>
                        <label className="text-white text-sm font-semibold mb-2 block">Email</label>
                        <input
                            type="email"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="your@email.com"
                            className="w-full bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-3 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            onKeyPress={(e) => e.key === 'Enter' && handleAuth()}
                        />
                    </div>

                    <div>
                        <label className="text-white text-sm font-semibold mb-2 block">Password</label>
                        <input
                            type="password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-3 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            onKeyPress={(e) => e.key === 'Enter' && handleAuth()}
                        />
                    </div>

                    <button
                        onClick={handleAuth}
                        disabled={loading}
                        className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg"
                    >
                        {loading ? 'Please wait...' : (isRegistering ? 'Create Account' : 'Login')}
                    </button>

                    <button
                        onClick={() => {
                            setIsRegistering(!isRegistering);
                            setError('');
                        }}
                        className="w-full text-purple-400 hover:text-purple-300 text-sm font-semibold transition-colors"
                    >
                        {isRegistering ? 'Already have an account? Login' : "Don't have an account? Register"}
                    </button>
                </div>
            </div>

            <div className="bg-slate-800 rounded-xl p-6 mt-6">
                <h3 className="text-white font-semibold mb-3">Setup Instructions</h3>
                <div className="text-slate-300 space-y-3 text-sm">
                    <div>
                        <p className="font-semibold text-purple-400">Local Development (MongoDB):</p>
                        <ol className="list-decimal ml-5 mt-2 space-y-1">
                            <li>Install MongoDB: <code className="text-purple-300">brew install mongodb-community</code></li>
                            <li>Start MongoDB: <code className="text-purple-300">mongod --dbpath ~/data/db</code></li>
                            <li>Create Express backend (see below)</li>
                            <li>Set USE_LOCAL_MONGODB = true in code</li>
                        </ol>
                    </div>
                    <div className="mt-4">
                        <p className="font-semibold text-purple-400">Production (MongoDB Atlas):</p>
                        <ol className="list-decimal ml-5 mt-2 space-y-1">
                            <li>Create free MongoDB Atlas account</li>
                            <li>Enable Data API in your cluster</li>
                            <li>Update MONGODB_CONFIG with your credentials</li>
                            <li>Set USE_LOCAL_MONGODB = false</li>
                        </ol>
                    </div>
                </div>
            </div>
        </div>
    );

    const renderHome = () => (
        <div className="max-w-4xl mx-auto">
            <div className="text-center mb-12">
                <div className="flex items-center justify-center gap-3 mb-4">
                    <Zap className="w-12 h-12 text-yellow-400" />
                    <h1 className="text-5xl font-bold text-white">Smart Code Updater</h1>
                </div>
                <p className="text-slate-300 text-lg">AI-powered targeted code modifications with Git integration</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
                <button
                    onClick={createNewProject}
                    className="bg-gradient-to-br from-purple-600 to-blue-600 p-8 rounded-xl hover:from-purple-700 hover:to-blue-700 transition-all transform hover:scale-105 shadow-xl"
                >
                    <FileEdit className="w-12 h-12 text-white mx-auto mb-4" />
                    <h3 className="text-white font-bold text-xl mb-2">New Project</h3>
                    <p className="text-purple-100 text-sm">Start a fresh code project</p>
                </button>

                <button
                    onClick={() => setCurrentPage('github')}
                    className="bg-gradient-to-br from-slate-700 to-slate-900 p-8 rounded-xl hover:from-slate-600 hover:to-slate-800 transition-all transform hover:scale-105 shadow-xl"
                >
                    <Github className="w-12 h-12 text-white mx-auto mb-4" />
                    <h3 className="text-white font-bold text-xl mb-2">Import from GitHub</h3>
                    <p className="text-slate-300 text-sm">Clone a repository</p>
                </button>

                <button
                    onClick={() => setCurrentPage('projects')}
                    className="bg-gradient-to-br from-emerald-600 to-teal-600 p-8 rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-all transform hover:scale-105 shadow-xl"
                >
                    <FolderOpen className="w-12 h-12 text-white mx-auto mb-4" />
                    <h3 className="text-white font-bold text-xl mb-2">My Projects</h3>
                    <p className="text-emerald-100 text-sm">View saved projects ({projects.length})</p>
                </button>
            </div>

            <div className="bg-slate-800 rounded-xl p-8">
                <h3 className="text-white font-semibold text-xl mb-4">How It Works</h3>
                <ol className="text-slate-300 space-y-3">
                    <li className="flex gap-3">
                        <span className="text-purple-400 font-bold">1.</span>
                        <span>Import code from GitHub or create a new project</span>
                    </li>
                    <li className="flex gap-3">
                        <span className="text-purple-400 font-bold">2.</span>
                        <span>AI analyzes your codebase and makes targeted updates</span>
                    </li>
                    <li className="flex gap-3">
                        <span className="text-purple-400 font-bold">3.</span>
                        <span>Commit and push changes directly to GitHub</span>
                    </li>
                    <li className="flex gap-3">
                        <span className="text-purple-400 font-bold">4.</span>
                        <span>Save up to 90% on token usage with smart updates</span>
                    </li>
                </ol>
            </div>
        </div>
    );

    const renderGithub = () => {
        return (
            <div className="max-w-6xl mx-auto">
                <h2 className="text-3xl font-bold text-white mb-8 flex items-center gap-3">
                    <Github className="w-8 h-8" />
                    Import from GitHub
                </h2>

                <div className="bg-slate-800 rounded-xl p-8 mb-6">
                    <div className="mb-6">
                        <label className="text-white font-semibold mb-2 block">GitHub URL</label>
                        <input
                            type="text"
                            value={githubUrl}
                            onChange={(e) => setGithubUrl(e.target.value)}
                            placeholder="https://github.com/username/repo"
                            className="w-full bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-3 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        />
                    </div>

                    <div className="mb-6">
                        <label className="text-white font-semibold mb-2 block">Personal Access Token</label>
                        <input
                            type="password"
                            value={githubToken}
                            onChange={(e) => setGithubToken(e.target.value)}
                            placeholder="ghp_xxxxxxxxxxxx (required for private repos and push access)"
                            className="w-full bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-3 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        />
                        <p className="text-slate-400 text-sm mt-2">Required for committing changes back to GitHub</p>
                    </div>

                    <button
                        onClick={() => fetchGithubFiles(githubUrl, githubToken)}
                        disabled={loading || !githubUrl}
                        className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg"
                    >
                        {loading ? 'Fetching Files...' : 'Fetch Repository'}
                    </button>
                </div>

                {githubFiles.length > 0 && (
                    <div className="bg-slate-800 rounded-xl p-8 mb-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-white font-semibold text-xl">
                                Select Files to Import ({selectedFiles.length} selected)
                            </h3>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setSelectedFiles(githubFiles.map(f => f.path))}
                                    className="text-purple-400 hover:text-purple-300 text-sm font-semibold"
                                >
                                    Select All
                                </button>
                                <span className="text-slate-600">|</span>
                                <button
                                    onClick={() => setSelectedFiles([])}
                                    className="text-purple-400 hover:text-purple-300 text-sm font-semibold"
                                >
                                    Clear All
                                </button>
                            </div>
                        </div>

                        <div className="max-h-96 overflow-y-auto space-y-2 mb-6">
                            {githubFiles.map((file) => (
                                <div
                                    key={file.path}
                                    onClick={() => toggleFileSelection(file.path)}
                                    className={`p-4 rounded-lg cursor-pointer transition-all ${
                                        selectedFiles.includes(file.path)
                                            ? 'bg-purple-600 border-2 border-purple-400'
                                            : 'bg-slate-900 border-2 border-slate-700 hover:border-slate-600'
                                    }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="checkbox"
                                                checked={selectedFiles.includes(file.path)}
                                                onChange={() => {}}
                                                className="w-5 h-5 rounded"
                                            />
                                            <div>
                                                <p className="text-white font-mono text-sm">{file.path}</p>
                                                <p className="text-slate-400 text-xs">
                                                    {(file.size / 1024).toFixed(2)} KB
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <button
                            onClick={importSelectedFiles}
                            disabled={loading || selectedFiles.length === 0}
                            className="w-full bg-gradient-to-r from-green-600 to-emerald-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-green-700 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg"
                        >
                            {loading ? 'Importing...' : `Import ${selectedFiles.length} Selected File(s)`}
                        </button>
                    </div>
                )}

                <div className="bg-slate-800 rounded-xl p-6">
                    <h3 className="text-white font-semibold mb-3">Features</h3>
                    <ul className="text-slate-300 space-y-2 text-sm">
                        <li>✅ Automatically excludes hidden files (.git, .env, etc.)</li>
                        <li>✅ Imports entire repository structure</li>
                        <li>✅ AI can access all files for context</li>
                        <li>✅ Commit and push changes back to GitHub</li>
                    </ul>
                </div>
            </div>
        );
    };

    const renderProjects = () => (
        <div className="max-w-6xl mx-auto">
            <h2 className="text-3xl font-bold text-white mb-8 flex items-center gap-3">
                <FolderOpen className="w-8 h-8" />
                My Projects
            </h2>

            {projects.length === 0 ? (
                <div className="bg-slate-800 rounded-xl p-12 text-center">
                    <FolderOpen className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-400 text-lg mb-4">No projects yet</p>
                    <button
                        onClick={createNewProject}
                        className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700 transition-colors"
                    >
                        Create Your First Project
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map((project) => (
                        <div key={project._id} className="bg-slate-800 rounded-xl p-6 hover:ring-2 hover:ring-purple-500 transition-all">
                            <div className="flex items-start justify-between mb-3">
                                <h3 className="text-white font-bold text-lg">{project.name}</h3>
                                {project.githubUrl && (
                                    <Github className="w-5 h-5 text-slate-400" />
                                )}
                            </div>
                            <p className="text-slate-400 text-sm mb-2">
                                Last modified: {new Date(project.lastModified).toLocaleDateString()}
                            </p>
                            <p className="text-slate-500 text-xs mb-4">
                                {project.files?.length || 0} files • {project.history?.length || 0} changes
                            </p>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => loadProject(project)}
                                    className="flex-1 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors text-sm"
                                >
                                    Open
                                </button>
                                <button
                                    onClick={() => deleteProject(project._id)}
                                    className="bg-red-600 text-white p-2 rounded-lg hover:bg-red-700 transition-colors"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );

    const renderEditor = () => (
        <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                        <FileEdit className="w-7 h-7" />
                        {currentProject?.name || 'Untitled Project'}
                    </h2>
                    {currentProject?.files && (
                        <p className="text-slate-400 text-sm mt-1">
                            {currentProject.files.length} files • Editing: {currentFilePath || 'No file selected'}
                        </p>
                    )}
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={saveProject}
                        className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
                    >
                        <Save className="w-4 h-4" />
                        Save
                    </button>
                    {currentProject?.githubUrl && (
                        <button
                            onClick={() => setShowCommitDialog(true)}
                            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
                        >
                            <GitCommit className="w-4 h-4" />
                            Commit & Push
                        </button>
                    )}
                    <button
                        onClick={exportProject}
                        className="bg-slate-600 text-white px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors flex items-center gap-2"
                    >
                        <Download className="w-4 h-4" />
                        Export
                    </button>
                </div>
            </div>

            {showCommitDialog && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-slate-800 rounded-xl p-8 max-w-md w-full mx-4">
                        <h3 className="text-white font-bold text-xl mb-4">Commit & Push to GitHub</h3>
                        <div className="mb-4">
                            <label className="text-white text-sm font-semibold mb-2 block">Commit Message</label>
                            <textarea
                                value={commitMessage}
                                onChange={(e) => setCommitMessage(e.target.value)}
                                placeholder="Update code with AI improvements..."
                                className="w-full bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-3 h-24 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            />
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={handleGitCommit}
                                disabled={loading}
                                className="flex-1 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                            >
                                {loading ? 'Committing...' : 'Commit & Push'}
                            </button>
                            <button
                                onClick={() => {
                                    setShowCommitDialog(false);
                                    setCommitMessage('');
                                }}
                                className="bg-slate-600 text-white px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {currentProject?.files && currentProject.files.length > 1 && (
                <div className="bg-slate-800 rounded-lg p-6 mb-6">
                    <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
                        <FolderOpen className="w-5 h-5" />
                        Project Structure ({currentProject.files.length} files)
                    </h3>
                    <div className="bg-slate-900 p-4 rounded-lg mb-4 max-h-60 overflow-y-auto">
            <pre className="text-slate-300 text-xs font-mono whitespace-pre">
{buildFileTree(currentProject.files)}
            </pre>
                    </div>
                    <label className="text-white font-semibold mb-3 block">Active Files - Select to Edit</label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {currentProject.files
                            .filter(f => currentProject.activeFiles?.includes(f.path) || !currentProject.activeFiles)
                            .map((f) => (
                                <button
                                    key={f.path}
                                    onClick={() => {
                                        setFile(f.content);
                                        setCurrentFilePath(f.path);
                                    }}
                                    className={`p-3 rounded-lg text-left transition-all ${
                                        currentFilePath === f.path
                                            ? 'bg-purple-600 text-white'
                                            : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                                    }`}
                                >
                                    <p className="font-mono text-sm truncate">{f.path}</p>
                                    <p className="text-xs opacity-75 mt-1">{(f.content.length / 1024).toFixed(1)}KB</p>
                                </button>
                            ))}
                    </div>
                    <p className="text-slate-400 text-xs mt-3">
                        💡 AI can access all {currentProject.files.length} files for context
                    </p>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                <div className="bg-slate-800 rounded-lg p-6 shadow-xl">
                    <label className="flex items-center gap-2 text-white font-semibold mb-3">
                        <FileEdit className="w-5 h-5" />
                        Current File Content
                    </label>
                    <textarea
                        value={file}
                        onChange={(e) => setFile(e.target.value)}
                        placeholder="Select a file to edit..."
                        className="w-full h-64 bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-4 font-mono text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                </div>

                <div className="bg-slate-800 rounded-lg p-6 shadow-xl">
                    <label className="flex items-center gap-2 text-white font-semibold mb-3">
                        <Settings className="w-5 h-5" />
                        Update Instructions
                    </label>
                    <textarea
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        placeholder="Describe what you want to change..."
                        className="w-full h-64 bg-slate-900 text-slate-100 border border-slate-700 rounded-lg p-4 text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                </div>
            </div>

            {aiLogs.length > 0 && (
                <div className="bg-slate-800 rounded-lg p-4 mb-6">
                    <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
                        <Zap className="w-4 h-4" />
                        AI Activity Log
                    </h3>
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                        {aiLogs.map((log, idx) => (
                            <p key={idx} className="text-slate-300 text-sm font-mono">{log}</p>
                        ))}
                    </div>
                </div>
            )}

            <div className="text-center mb-6">
                <button
                    onClick={analyzeAndUpdate}
                    disabled={loading}
                    className="bg-gradient-to-r from-purple-600 to-blue-600 text-white px-8 py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-105 shadow-lg"
                >
                    {loading ? 'Analyzing...' : 'Analyze & Update'}
                </button>
                {currentProject?.files && (
                    <p className="text-slate-400 text-sm mt-2">
                        AI can access all {currentProject.files.length} files in the project for context
                    </p>
                )}
            </div>

            {error && (
                <div className="bg-red-900/50 border border-red-500 rounded-lg p-4 mb-6">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                        <p className="text-red-200">{error}</p>
                    </div>
                </div>
            )}

            {result && (
                <div className="space-y-6">
                    <div className="bg-green-900/30 border border-green-500 rounded-lg p-4">
                        <div className="flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                                <p className="text-green-200 font-semibold mb-2">Update Successful!</p>
                                <p className="text-green-300 text-sm">{result.explanation}</p>
                                <p className="text-green-400 text-xs mt-2">
                                    Lines {result.lineRange} in {currentFilePath}
                                    {result.filesAccessed?.length > 0 && ` • Context from ${result.filesAccessed.length} file(s)`}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-slate-400 text-sm">Original Tokens</p>
                            <p className="text-3xl font-bold text-white">{result.stats.originalTokens}</p>
                        </div>
                        <div className="bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-slate-400 text-sm">Update Tokens</p>
                            <p className="text-3xl font-bold text-purple-400">{result.stats.updateTokens}</p>
                        </div>
                        <div className="bg-slate-800 rounded-lg p-4 text-center">
                            <p className="text-slate-400 text-sm">Tokens Saved</p>
                            <p className="text-3xl font-bold text-green-400">{result.stats.tokensSaved}</p>
                            <p className="text-green-300 text-sm">({result.stats.percentSaved}%)</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="bg-slate-800 rounded-lg p-6">
                            <h3 className="text-red-400 font-semibold mb-3 flex items-center gap-2">
                                <span className="w-2 h-2 bg-red-400 rounded-full"></span>
                                Old Code
                            </h3>
                            <pre className="bg-slate-900 text-red-300 p-4 rounded-lg text-sm overflow-x-auto border-l-4 border-red-500">
                {result.oldCode}
              </pre>
                        </div>

                        <div className="bg-slate-800 rounded-lg p-6">
                            <h3 className="text-green-400 font-semibold mb-3 flex items-center gap-2">
                                <span className="w-2 h-2 bg-green-400 rounded-full"></span>
                                New Code
                            </h3>
                            <pre className="bg-slate-900 text-green-300 p-4 rounded-lg text-sm overflow-x-auto border-l-4 border-green-500">
                {result.newCode}
              </pre>
                        </div>
                    </div>
                </div>
            )}

            {currentProject?.history && currentProject.history.length > 0 && (
                <div className="bg-slate-800 rounded-lg p-6 mt-6">
                    <h3 className="text-white font-semibold mb-4">Change History</h3>
                    <div className="space-y-3">
                        {currentProject.history.slice(-5).reverse().map((change, idx) => (
                            <div key={idx} className="bg-slate-900 p-3 rounded-lg">
                                <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                        {change.action === 'git_commit' ? (
                                            <>
                                                <p className="text-green-400 text-sm flex items-center gap-2">
                                                    <GitCommit className="w-4 h-4" />
                                                    {change.message}
                                                </p>
                                            </>
                                        ) : (
                                            <p className="text-slate-300 text-sm">{change.instruction}</p>
                                        )}
                                        {change.filePath && (
                                            <p className="text-purple-400 text-xs mt-1 font-mono">📁 {change.filePath}</p>
                                        )}
                                        {change.filesAccessed && change.filesAccessed.length > 0 && (
                                            <p className="text-blue-400 text-xs mt-1">
                                                🤖 Read {change.filesAccessed.length} file(s): {change.filesAccessed.join(', ')}
                                            </p>
                                        )}
                                    </div>
                                    <p className="text-slate-500 text-xs ml-4">
                                        {new Date(change.timestamp).toLocaleString()}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div className="min-h-screen w-full bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-8">
            {user && currentPage !== 'login' && (
                <div className="max-w-6xl mx-auto mb-8">
                    <div className="flex items-center justify-between bg-slate-800 p-2 rounded-lg">
                        <div className="flex gap-4">
                            <button
                                onClick={() => setCurrentPage('home')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                                    currentPage === 'home' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                                }`}
                            >
                                <Home className="w-4 h-4" />
                                Home
                            </button>
                            <button
                                onClick={() => setCurrentPage('github')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                                    currentPage === 'github' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                                }`}
                            >
                                <Github className="w-4 h-4" />
                                GitHub
                            </button>
                            <button
                                onClick={() => setCurrentPage('projects')}
                                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                                    currentPage === 'projects' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                                }`}
                            >
                                <FolderOpen className="w-4 h-4" />
                                Projects
                            </button>
                            {currentProject && (
                                <button
                                    onClick={() => setCurrentPage('editor')}
                                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                                        currentPage === 'editor' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                                    }`}
                                >
                                    <FileEdit className="w-4 h-4" />
                                    Editor
                                </button>
                            )}
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2 text-slate-300 text-sm">
                                <User className="w-4 h-4" />
                                {user.email}
                            </div>
                            <button
                                onClick={handleLogout}
                                className="flex items-center gap-2 px-4 py-2 rounded-lg text-slate-300 hover:bg-slate-700 transition-colors"
                            >
                                <LogOut className="w-4 h-4" />
                                Logout
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {currentPage === 'login' && renderLogin()}
            {currentPage === 'home' && renderHome()}
            {currentPage === 'github' && renderGithub()}
            {currentPage === 'projects' && renderProjects()}
            {currentPage === 'editor' && renderEditor()}
        </div>
    );
}