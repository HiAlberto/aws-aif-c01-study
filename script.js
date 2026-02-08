// State
let currentTab = 'practice';
let practiceIndex = 0;
let mistakeIndex = 0;
let cardIndex = 0;
let examQuestions = [];
let examAnswers = {};
let examTimerInterval;
let mistakes = JSON.parse(localStorage.getItem('aws_mistakes') || '[]');

// Knowledge Graph Data - Will be populated dynamically
let graphNodes = [];
let graphEdges = [];
let network = null;

// Knowledge Cards - Will be generated from questions
let knowledgeCards = [];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadPracticeQuestion();
    updateMistakeCount();
    generateKnowledgeCards(); // Generate cards from questions
    
    // Create Modal for Graph
    const modalHtml = `
        <div id="graphModal" class="modal-overlay" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:1000; justify-content:center; align-items:center;">
            <div style="background:white; padding:30px; border-radius:12px; max-width:800px; width:90%; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 10px 25px rgba(0,0,0,0.2);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid #e2e8f0; padding-bottom:15px;">
                    <h2 id="modalTitle" style="margin:0; color:#0f172a; font-size:1.5rem;">相关题目</h2>
                    <button onclick="closeGraphModal()" style="background:none; border:none; font-size:24px; cursor:pointer; color:#64748b;">×</button>
                </div>
                <div id="modalContent" style="overflow-y:auto; flex:1;"></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
});

// Tab Switching
function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.sidebar nav button').forEach(el => el.classList.remove('active'));
    
    document.getElementById(tabId).classList.add('active');
    document.querySelector(`#btn-${tabId}`).classList.add('active');
    currentTab = tabId;

    if (tabId === 'mistakes') loadMistakeQuestion();
    if (tabId === 'graph') setTimeout(initGraph, 100); // Slight delay for layout
    if (tabId === 'cards') loadCard();
    if (tabId === 'guide') loadExamGuide();
    if (tabId === 'exam') initExamPreview();
}

// Generate Knowledge Cards from questions
// Updated Requirement: Concepts and Explanations from ALL questions (No sorting by mistakes)
function generateKnowledgeCards() {
    // Just map all questions directly
    // Use the question ID or extracted key concept as title
    // But since extracting concepts automatically is hard, we will use "相关概念 (Concept)"
    // and the question text as context.
    
    knowledgeCards = allQuestions.map(q => {
        // Summarize concept from question/explanation
        // Since we can't use an LLM for real-time extraction, we use heuristics + regex
        // or just use the explanation text if it's structured.
        // The user wants "Concept + Explanation".
        // Let's try to extract the subject of the question.
        
        // Naive extraction: First few words of explanation often define the concept? 
        // e.g. "SageMaker Clarify is..."
        // Or look for capital words in the question.
        
        let conceptTitle = "核心知识点";
        let conceptDesc = q.explanation || "暂无详细解析";
        
        // Attempt to extract a better title
        // 1. Look for known service names in the text
        const servicePattern = /(Amazon|AWS) [A-Za-z0-9]+/g;
        const matches = (q.question + " " + q.explanation).match(servicePattern);
        if (matches && matches.length > 0) {
            // Pick the most frequent or first one
            conceptTitle = matches[0];
        } else if (q.explanation.includes("：")) {
             // Sometimes explanation starts with "Concept: ..."
             conceptTitle = q.explanation.split("：")[0].substring(0, 20);
        }
        
        // Ensure description is concise (under 50 words approx) for the card front if we were to put it there,
        // but user asked for "Concept + Explanation" as a complete point.
        // User said: "Knowledge card, is a complete knowledge point, word count within 50 words"
        // This implies the card *content* should be short.
        
        // Let's truncate the explanation to be roughly 50 words (~100-150 chars in Chinese/English mix)
        if (conceptDesc.length > 150) {
            conceptDesc = conceptDesc.substring(0, 140) + "...";
        }
        
        return {
            id: q.id,
            front: `<div style="display:flex; flex-direction:column; align-items:flex-start; height:100%; justify-content:flex-start; padding:20px; text-align:left;">
                      <div style="font-size:0.9rem; color:#64748b; text-transform:uppercase; margin-bottom:15px; letter-spacing:1px; width:100%; text-align:left;">知识点 ID: ${q.id}</div>
                      <h2 class="card-concept-title" style="font-size:1.5rem; color:#0ea5e9; margin-bottom:20px; text-align:left; width:100%;">${conceptTitle}</h2>
                      <div style="line-height:1.6; font-size:1.1rem; color:#334155; text-align:left; width:100%;">
                        ${conceptDesc}
                      </div>
                    </div>`,
            back: `<div style="text-align:left; height:100%; overflow-y:auto; display:flex; flex-direction:column; justify-content:center;">
                     <h4 style="color:#ffffff; margin-top:0; border-bottom:1px solid rgba(255,255,255,0.2); padding-bottom:10px;">关联题目</h4>
                     <div style="line-height:1.6; font-size:1rem; color:#e0f2fe;">${q.question}</div>
                     <div style="margin-top:20px; font-weight:bold; color:#a7f3d0;">正确答案: ${q.answer}</div>
                   </div>`
        };
    });
    
    // Shuffle cards for variety? Or keep order? 
    // User said "not based on mistake order", usually implies sequential or random. 
    // Let's keep sequential for now as it's easier to track.
    
    cardIndex = 0;
}

// Practice Mode
function loadPracticeQuestion() {
    const container = document.getElementById('practice-card');
    const q = allQuestions[practiceIndex];
    
    // Update Header Progress
    const headerProgress = document.getElementById('practice-progress-header');
    if (headerProgress) {
        headerProgress.style.display = 'inline-block';
        headerProgress.innerText = `第 ${practiceIndex + 1} 题 / 共 ${allQuestions.length} 题`;
    }
    
    renderQuestion(container, q, (selected) => {
        const isCorrect = selected === q.answer;
        if (!isCorrect) {
            addToMistakes(q.id);
            // Regenerate cards to prioritize this new mistake
            generateKnowledgeCards(); 
        }
        return { isCorrect, explanation: q.explanation, correct: q.answer };
    });
}

function nextQuestion() {
    if (currentTab === 'practice') {
        if (practiceIndex < allQuestions.length - 1) {
            practiceIndex++;
            loadPracticeQuestion();
        }
    } else if (currentTab === 'mistakes') {
        if (mistakeIndex < mistakes.length - 1) {
            mistakeIndex++;
            loadMistakeQuestion();
        }
    }
}

function prevQuestion() {
    if (currentTab === 'practice') {
        if (practiceIndex > 0) {
            practiceIndex--;
            loadPracticeQuestion();
        }
    } else if (currentTab === 'mistakes') {
        if (mistakeIndex > 0) {
            mistakeIndex--;
            loadMistakeQuestion();
        }
    }
}

function resetProgress() {
    if(confirm('确定重置练习进度吗？')) {
        practiceIndex = 0;
        loadPracticeQuestion();
    }
}

// Render Helper
function renderQuestion(container, q, onAnswer) {
    const isMulti = q.answer.length > 1;
    const typeLabel = isMulti ? 
        '<span style="background:#fef3c7; color:#d97706; padding:2px 8px; border-radius:4px; font-size:0.8em; font-weight:bold; margin-right:8px;">多项选择</span>' : 
        '<span style="background:#e0f2fe; color:#0369a1; padding:2px 8px; border-radius:4px; font-size:0.8em; font-weight:bold; margin-right:8px;">单项选择</span>';
        
    // Strip hint text like "（选择两项。）" from question display
    const cleanQuestion = q.question.replace(/（选择.*项。）/g, '').replace(/\(Select .* options.\)/g, '');

    let html = `
        <div class="question-text">
            <div style="margin-bottom:8px; display:flex; align-items:center;">
                ${typeLabel}
                <span style="color:#64748b; font-size:0.9em;">#${q.id}</span>
            </div>
            ${cleanQuestion.replace(/\n/g, '<br>')}
        </div>
        <ul class="options-list">
            ${Object.entries(q.options).map(([key, val]) => `
                <li>
                    <button class="option-btn" onclick="handleAnswer(this, '${key}', ${q.id}, ${isMulti})">
                        <span style="font-weight:600; margin-right:10px;">${key}.</span> ${val}
                    </button>
                </li>
            `).join('')}
        </ul>
        ${isMulti ? `<button id="submit-multi-${q.id}" onclick="submitMultiAnswer(${q.id}, '${q.answer}')" style="margin-top:15px; display:none;" class="primary-btn">提交答案</button>` : ''}
        <div class="feedback" id="feedback-${q.id}"></div>
    `;
    container.innerHTML = html;
    
    // Store selected answers for multi-choice
    let multiSelected = new Set();
    
    // Remove previous global handlers to prevent conflicts
    window.handleAnswer = null;
    window.submitMultiAnswer = null;

    window.handleAnswer = function(btn, selected, qId, isMulti) {
        const optionsList = btn.parentElement.parentElement;
        if (optionsList.classList.contains('answered')) return;
        
        if (!isMulti) {
            // Single Choice Logic
            const result = onAnswer(selected);
            showFeedback(qId, optionsList, result, btn, true);
        } else {
            // Multi Choice Logic
            btn.classList.toggle('selected');
            if (btn.classList.contains('selected')) {
                multiSelected.add(selected);
            } else {
                multiSelected.delete(selected);
            }
            
            // Show/Hide submit button
            const submitBtn = document.getElementById(`submit-multi-${qId}`);
            if (submitBtn) {
                if (multiSelected.size > 0) {
                    submitBtn.style.display = 'inline-block';
                } else {
                    submitBtn.style.display = 'none';
                }
            }
        }
    };

    window.submitMultiAnswer = function(qId, correctAns) {
        const userAns = Array.from(multiSelected).sort().join('');
        // Call the parent onAnswer to log mistake/progress
        const result = onAnswer(userAns); 

        const submitBtn = document.getElementById(`submit-multi-${qId}`);
        const optionsList = submitBtn.previousElementSibling;
        const feedbackEl = document.getElementById(`feedback-${qId}`);
        
        optionsList.classList.add('answered');
        submitBtn.style.display = 'none'; 

        // Visual Marking for Multi
        const buttons = optionsList.querySelectorAll('.option-btn');
        buttons.forEach(b => {
             // Extract key from "A. Option Text" -> "A"
             const key = b.innerText.trim().charAt(0);
             
             if (correctAns.includes(key)) {
                 b.classList.add('correct'); // Correct answers always green
             }
             if (multiSelected.has(key) && !correctAns.includes(key)) {
                 b.classList.add('wrong'); 
             }
        });
        
        showFeedbackMulti(feedbackEl, result);
    };

    function showFeedback(qId, optionsList, result, btn, isSingle) {
        const feedbackEl = document.getElementById(`feedback-${qId}`);
        optionsList.classList.add('answered');
        
        if (result.isCorrect) {
            btn.classList.add('correct');
            feedbackEl.innerHTML = `<div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;"><span style="color:#22c55e; font-size:1.5em;">✓</span> <strong style="color:#166534;">回答正确!</strong></div><div style="color:#334155; line-height:1.6;">${result.explanation}</div>`;
            feedbackEl.style.backgroundColor = '#f0fdf4';
            feedbackEl.style.borderLeftColor = '#22c55e';
        } else {
            btn.classList.add('wrong');
            feedbackEl.innerHTML = `<div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;"><span style="color:#ef4444; font-size:1.5em;">✗</span> <strong style="color:#991b1b;">回答错误。正确答案是 ${result.correct}</strong></div><div style="color:#334155; line-height:1.6;">${result.explanation}</div>`;
            feedbackEl.style.backgroundColor = '#fef2f2';
            feedbackEl.style.borderLeftColor = '#ef4444';
            
            if(isSingle) {
                const buttons = optionsList.querySelectorAll('.option-btn');
                buttons.forEach(b => {
                    const key = b.innerText.trim().charAt(0);
                    if (key === result.correct) {
                        b.classList.add('correct');
                    }
                });
            }
        }
        feedbackEl.style.display = 'block';
    }

    function showFeedbackMulti(feedbackEl, result) {
         if (result.isCorrect) {
            feedbackEl.innerHTML = `<div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;"><span style="color:#22c55e; font-size:1.5em;">✓</span> <strong style="color:#166534;">回答正确!</strong></div><div style="color:#334155; line-height:1.6;">${result.explanation}</div>`;
            feedbackEl.style.backgroundColor = '#f0fdf4';
            feedbackEl.style.borderLeftColor = '#22c55e';
        } else {
            feedbackEl.innerHTML = `<div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;"><span style="color:#ef4444; font-size:1.5em;">✗</span> <strong style="color:#991b1b;">回答错误。正确答案是 ${result.correct}</strong></div><div style="color:#334155; line-height:1.6;">${result.explanation}</div>`;
            feedbackEl.style.backgroundColor = '#fef2f2';
            feedbackEl.style.borderLeftColor = '#ef4444';
        }
        feedbackEl.style.display = 'block';
    }
}

// Mistakes Mode
function addToMistakes(id) {
    if (!mistakes.includes(id)) {
        mistakes.push(id);
        mistakes.sort((a,b) => a-b);
        localStorage.setItem('aws_mistakes', JSON.stringify(mistakes));
        updateMistakeCount();
    }
}

function updateMistakeCount() {
    document.getElementById('mistake-count').innerText = mistakes.length;
}

function loadMistakeQuestion() {
    const container = document.getElementById('mistake-card');
    if (mistakes.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding: 60px 20px;">
                <div style="font-size:3rem; margin-bottom:20px;">🎉</div>
                <h3 style="color:#334155;">太棒了！目前没有错题。</h3>
                <p style="color:#64748b;">去练习模式挑战一下吧！</p>
            </div>`;
        return;
    }
    const qId = mistakes[mistakeIndex];
    const q = allQuestions.find(x => x.id === qId);
    
    if (!q) {
        container.innerHTML = '<p>加载错题时出现问题。</p>';
        return;
    }
    
    // Add navigation specifically for mistakes
    const navHtml = `
        <div style="display:flex; justify-content:space-between; margin-bottom:15px; color:#64748b; font-size:0.9em;">
            <span>错题 ${mistakeIndex + 1} / ${mistakes.length}</span>
            <span>ID: ${q.id}</span>
        </div>
    `;
    
    renderQuestion(container, q, (selected) => {
        const isCorrect = selected === q.answer;
        return { isCorrect, explanation: q.explanation, correct: q.answer };
    });
    
    container.insertAdjacentHTML('afterbegin', navHtml);
}

function clearMistakes() {
    if(confirm('确定清空所有错题记录吗？')) {
        mistakes = [];
        localStorage.setItem('aws_mistakes', '[]');
        updateMistakeCount();
        loadMistakeQuestion();
        generateKnowledgeCards();
    }
}

// Enhanced Knowledge Graph
function initGraph() {
    if (network) {
        network.destroy(); // Rebuild to fit new container size if changed
    }
    
    const keywordMap = new Map();
    
    // Define standard casing for common acronyms
    const properCaseMap = {
        'vpc': 'VPC',
        'ec2': 'EC2',
        's3': 'S3',
        'iam': 'IAM',
        'kms': 'KMS',
        'rds': 'RDS',
        'emr': 'EMR',
        'ebs': 'EBS',
        'efs': 'EFS',
        'fsx': 'FSx',
        'api gateway': 'API Gateway',
        'sns': 'SNS',
        'sqs': 'SQS',
        'ses': 'SES',
        'elb': 'ELB',
        'alb': 'ALB',
        'nlb': 'NLB',
        'nat gateway': 'NAT Gateway',
        'vpn': 'VPN',
        'dx': 'Direct Connect',
        'qldb': 'QLDB',
        'ddb': 'DynamoDB',
        'dynamodb': 'DynamoDB',
        'kinesis': 'Kinesis',
        'glue': 'Glue',
        'athena': 'Athena',
        'quicksight': 'QuickSight',
        'redshift': 'Redshift',
        'opensearch': 'OpenSearch',
        'msk': 'MSK',
        'step functions': 'Step Functions',
        'appflow': 'AppFlow',
        'eventbridge': 'EventBridge',
        'cloudwatch': 'CloudWatch',
        'cloudtrail': 'CloudTrail',
        'config': 'Config',
        'macie': 'Macie',
        'guardduty': 'GuardDuty',
        'inspector': 'Inspector',
        'shield': 'Shield',
        'waf': 'WAF',
        'fargate': 'Fargate',
        'ecs': 'ECS',
        'eks': 'EKS',
        'ecr': 'ECR',
        'lambda': 'Lambda',
        'batch': 'Batch',
        'sagemaker': 'SageMaker',
        'bedrock': 'Bedrock',
        'rekognition': 'Rekognition',
        'polly': 'Polly',
        'transcribe': 'Transcribe',
        'translate': 'Translate',
        'textract': 'Textract',
        'comprehend': 'Comprehend',
        'lex': 'Lex',
        'kendra': 'Kendra',
        'forecast': 'Forecast',
        'personalize': 'Personalize',
        'fraud detector': 'Fraud Detector',
        'monitron': 'Monitron',
        'lookout': 'Lookout',
        'codeguru': 'CodeGuru',
        'codewhisperer': 'CodeWhisperer'
    };

    // Sub-topics for large categories (SageMaker & Bedrock)
    // We will look for these specifically to create child nodes
    const subTopics = {
        'SageMaker': [
            'Ground Truth', 'Data Wrangler', 'Feature Store', 'Clarify', 'JumpStart', 
            'Autopilot', 'Canvas', 'Studio', 'Model Monitor', 'Model Registry', 
            'Pipelines', 'Training Compiler', 'Inference', 'Endpoints', 'Notebooks', 
            'Debugger', 'Edge Manager', 'Neo', 'Processing', 'Experiments'
        ],
        'Bedrock': [
            'Knowledge Base', 'Agents', 'Guardrails', 'Provisioned Throughput', 
            'Model Customization', 'Fine-tuning', 'Continued Pre-training', 
            'Playground', 'Watermark', 'Titan', 'Claude', 'Jurassic', 'Llama', 'Stable Diffusion'
        ]
    };

    allQuestions.forEach(q => {
        const text = (q.question + " " + q.explanation).toLowerCase();
        
        // General extraction
        const generalPattern = /(sagemaker|bedrock|ec2|lambda|s3|iam|vpc|cloudwatch|kms|macie|rekognition|comprehend|textract|transcribe|lex|polly|kendra|qldb|dynamodb|rds|emr|glue|athena|quicksight|guardduty|shield|waf|artifact|auditmanager|xray|opensearch|neptune|redshift|elasticache|dax|dynamodb-streams|batch|step functions|fargate|ecs|eks|app runner|amplify|cognito|api gateway|iot|greengrass|sso|organizations|control tower|config|cloudtrail|backup|well-architected|trusted advisor|personalize|forecast|monitron|lookout|timestream|simplymonthly|outposts|panorama|proton|codeguru|codewhisperer|deepcomposer|deeplens|deepracer|frauddetector)/g;
        
        const matches = text.match(generalPattern);
        const foundKeywords = new Set();

        if (matches) {
            matches.forEach(m => {
                let term = properCaseMap[m] || m.charAt(0).toUpperCase() + m.slice(1);
                foundKeywords.add(term);
            });
        }

        // Sub-topic extraction for SageMaker and Bedrock
        // If the text contains the main topic, scan for sub-topics
        ['SageMaker', 'Bedrock'].forEach(mainTopic => {
            if (foundKeywords.has(mainTopic)) {
                subTopics[mainTopic].forEach(sub => {
                    if (text.includes(sub.toLowerCase())) {
                        const compositeKey = `${mainTopic} ${sub}`; // E.g. "SageMaker Clarify"
                        foundKeywords.add(compositeKey);
                    }
                });
            }
        });

        // Add to map
        foundKeywords.forEach(keyword => {
            if (!keywordMap.has(keyword)) {
                keywordMap.set(keyword, { count: 0, questions: [], related: new Set() });
            }
            keywordMap.get(keyword).count++;
            keywordMap.get(keyword).questions.push(q);
            
            // Link to other keywords in this question
            foundKeywords.forEach(other => {
                if (keyword !== other) {
                    keywordMap.get(keyword).related.add(other);
                }
            });
        });
    });
    
    // Build Nodes
    const nodes = [];
    const edges = [];
    const nodeSet = new Set();
    
    // Helper to add node
    const addNode = (id, label, group, size) => {
        if (!nodeSet.has(id)) {
            nodes.push({ 
                id: id, 
                label: label, 
                value: size,
                group: group,
                title: `${label}\n关联题目: ${keywordMap.get(label)?.questions.length || 0}题`
            });
            nodeSet.add(id);
        }
    };

    // Filter and add nodes
    keywordMap.forEach((data, keyword) => {
        // Skip very low frequency unless it's a sub-topic
        if (data.count < 1) return;

        const isSubTopic = keyword.includes('SageMaker ') || keyword.includes('Bedrock ');
        const isMainTopic = ['SageMaker', 'Bedrock'].includes(keyword);
        
        let group = 'service';
        let size = data.count;

        if (isMainTopic) {
            group = 'main';
            size = 40; // Force main topics to be big
        } else if (isSubTopic) {
            group = 'sub';
            size = Math.max(5, data.count * 2); // Boost sub-topic visibility
        }

        const nodeId = keyword.replace(/\s+/g, '_');
        addNode(nodeId, keyword, group, size);

        // Explicit hierarchical edges for sub-topics
        if (isSubTopic) {
            const parent = keyword.split(' ')[0]; // "SageMaker" or "Bedrock"
            const parentId = parent.replace(/\s+/g, '_');
            
            // Ensure parent exists
            if (!nodeSet.has(parentId) && keywordMap.has(parent)) {
                 addNode(parentId, parent, 'main', 40);
            }

            if (nodeSet.has(parentId)) {
                edges.push({
                    from: parentId,
                    to: nodeId,
                    length: 150,
                    width: 2,
                    color: { color: '#94a3b8', opacity: 0.6 }
                });
            }
        }
    });

    // Add co-occurrence edges (but avoid cluttering sub-topics too much)
    // We iterate specific pairs to avoid O(N^2) on all keywords
    keywordMap.forEach((data, k1) => {
        if (!nodeSet.has(k1.replace(/\s+/g, '_'))) return;
        
        data.related.forEach(k2 => {
            if (!nodeSet.has(k2.replace(/\s+/g, '_'))) return;
            
            // Don't duplicate the hierarchical edge we just made
            if (k1.startsWith(k2 + ' ') || k2.startsWith(k1 + ' ')) return;

            // Only draw edge if they appear together often enough
            // Or if they are main services
            const commonCount = data.questions.filter(q => {
                const k2Data = keywordMap.get(k2);
                return k2Data && k2Data.questions.includes(q);
            }).length;

            if (commonCount > 0) {
                 // Prevent duplicate edges (A->B and B->A)
                 if (k1 < k2) {
                     edges.push({
                        from: k1.replace(/\s+/g, '_'),
                        to: k2.replace(/\s+/g, '_'),
                        value: commonCount,
                        title: `共现 ${commonCount} 次`
                     });
                 }
            }
        });
    });

    const container = document.getElementById('mynetwork');
    const data = { nodes: nodes, edges: edges };
    const options = {
        nodes: { 
            shape: 'dot', 
            font: { size: 14, face: 'Outfit', color: '#1e293b' },
            borderWidth: 2,
            shadow: true,
        },
        groups: {
            main: {
                color: { background: '#3b82f6', border: '#1d4ed8' },
                font: { size: 20, color: '#ffffff', strokeWidth: 0, background: '#1d4ed8' },
                shape: 'hexagon'
            },
            sub: {
                color: { background: '#e0f2fe', border: '#0ea5e9' },
                font: { size: 12 }
            },
            service: {
                color: { background: '#f1f5f9', border: '#64748b' },
                font: { size: 14 }
            }
        },
        edges: {
            color: { color: '#cbd5e1', highlight: '#94a3b8' },
            smooth: { type: 'continuous' }
        },
        physics: { 
            stabilization: false,
            barnesHut: {
                gravitationalConstant: -3000,
                springConstant: 0.005,
                springLength: 200,
                avoidOverlap: 0.5
            },
            minVelocity: 0.75
        }
    };
    
    network = new vis.Network(container, data, options);
    
    // Click Handler - Show Modal
    network.on('click', function(params) {
        if (params.nodes.length > 0) {
            const nodeId = params.nodes[0];
            const keyword = nodeId.replace(/_/g, ' ');
            const questions = keywordMap.get(keyword).questions;
            
            showGraphModal(keyword, questions);
        }
    });
}

function showGraphModal(keyword, questions) {
    const modal = document.getElementById('graphModal');
    const title = document.getElementById('modalTitle');
    const content = document.getElementById('modalContent');
    
    title.innerText = `"${keyword}" 相关题目 (${questions.length})`;
    
    // Sort by ID
    questions.sort((a,b) => a.id - b.id);
    
    content.innerHTML = questions.map(q => `
        <div style="background:#f8fafc; padding:20px; border-radius:8px; margin-bottom:15px; border:1px solid #e2e8f0;">
            <div style="font-weight:600; margin-bottom:10px; color:#334155;">Q${q.id}: ${q.question.replace(/\n/g, '<br>')}</div>
            <div style="color:#0ea5e9; font-weight:700; margin-bottom:8px;">正确答案: ${q.answer}</div>
            <div style="color:#64748b; font-size:0.95em; padding-top:8px; border-top:1px solid #e2e8f0;">${q.explanation || '暂无解析'}</div>
        </div>
    `).join('');
    
    modal.style.display = 'flex';
}

function closeGraphModal() {
    document.getElementById('graphModal').style.display = 'none';
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('graphModal');
    if (event.target == modal) {
        modal.style.display = "none";
    }
}

// Cards Mode
function loadCard() {
    if (knowledgeCards.length === 0) return;
    
    const c = knowledgeCards[cardIndex];
    const container = document.getElementById('flashcard');
    
    // Reset flip
    container.classList.remove('flipped');

    document.getElementById('card-term').innerHTML = c.front;
    document.getElementById('card-desc').innerHTML = c.back;
    
    // Update counter
    let counter = document.getElementById('card-counter');
    if (!counter) {
        // Create if doesn't exist (hacky)
        const btnContainer = document.querySelector('#cards .navigation-buttons');
        const countSpan = document.createElement('span');
        countSpan.id = 'card-counter';
        countSpan.style.color = '#64748b';
        countSpan.style.fontWeight = '600';
        btnContainer.insertBefore(countSpan, btnContainer.children[1]); // Insert between buttons
        counter = countSpan;
    }
    counter.innerText = `${cardIndex + 1} / ${knowledgeCards.length}`;
}

function nextCard() {
    if (knowledgeCards.length === 0) return;
    cardIndex = (cardIndex + 1) % knowledgeCards.length;
    loadCard();
}

function prevCard() {
    if (knowledgeCards.length === 0) return;
    cardIndex = (cardIndex - 1 + knowledgeCards.length) % knowledgeCards.length;
    loadCard();
}

// Exam Guide Data
const examGuideData = [
    {
        title: "领域 1：AI 和 ML 基础知识",
        weight: "20%",
        tasks: [
            {
                title: "任务 1.1：解释基本 AI 概念和术语",
                desc: "定义基本 AI 术语（如 AI、ML、深度学习、神经网络、计算机视觉、NLP、模型、算法、训练、推理、偏见、公平性、拟合、LLM）。描述 AI、ML 和深度学习的异同。了解推理类型（批量、实时）。描述 AI 模型中的不同数据类型（标记/未标记、结构化/非结构化、文本/图像/时间序列）。描述有监督、无监督和强化学习。"
            },
            {
                title: "任务 1.2：确定 AI 的实际使用案例",
                desc: "了解 AI/ML 的应用价值（决策辅助、自动化）。确定不适合 AI 的场景（成本效益、需要确定性结果）。为特定案例选择 ML 技术（回归、分类、聚类）。识别真实 AI 应用（CV、NLP、语音识别、推荐、欺诈检测）。解释 AWS 托管 AI/ML 服务的功能（SageMaker, Transcribe, Translate, Comprehend, Lex, Polly）。"
            },
            {
                title: "任务 1.3：描述 ML 开发生命周期",
                desc: "ML 管道组件（数据收集、EDA、预处理、特征工程、训练、超参数优化、评估、部署、监控）。了解模型来源（开源预训练、自定义训练）。生产环境模型使用方法（托管 API、自托管 API）。识别 ML 管道各阶段的 AWS 服务（SageMaker, Data Wrangler, Feature Store, Model Monitor）。了解 MLOps 概念和评估 ML 模型的指标（准确率、AUC、F1、ROI）。"
            }
        ]
    },
    {
        title: "领域 2：生成式人工智能基础知识",
        weight: "24%",
        tasks: [
            {
                title: "任务 2.1：解释生成式人工智能的基本概念",
                desc: "理解基础概念（Token、分块、嵌入、向量、提示工程、Transformer、LLM、基础模型、多模态、扩散模型）。确定潜在用例（生成图像/视频/音频、摘要、聊天机器人、翻译、代码生成、搜索）。描述基础模型生命周期（数据选择、模型选择、预训练、微调、评估、部署、反馈）。"
            },
            {
                title: "任务 2.2：了解生成式人工智能解决业务问题的能力和局限性",
                desc: "描述优势（适应性、响应性、简单性）。确定缺点（幻觉、可解释性、不准确、不确定性）。选择模型时的考虑因素（类型、性能、能力、限制、合规性）。确定商业价值和指标（效率、转化率、准确率、CLV）。"
            },
            {
                title: "任务 2.3：描述用于构建生成式人工智能应用程序的 AWS 基础设施和技术",
                desc: "确定 AWS 服务（SageMaker JumpStart, Bedrock, PartyRock, Amazon Q）。描述使用 AWS 服务的优势（可访问性、效率、成本效益、上市速度）。了解 AWS 基础设施的益处（安全性、合规性）。了解成本权衡（响应能力、基于 Token 定价、预置吞吐量）。"
            }
        ]
    },
    {
        title: "领域 3：基础模型的应用",
        weight: "28%",
        tasks: [
            {
                title: "任务 3.1：描述设计使用基础模型的应用程序时有哪些注意事项",
                desc: "选择预训练模型的标准（成本、模态、延迟、多语言、大小）。了解推理参数影响（温度、长度）。定义 RAG 及其应用（Bedrock 知识库）。确定向量数据库服务（OpenSearch, Aurora, Neptune, DocumentDB, RDS）。解释自定义方法的成本权衡（预训练、微调、RAG）。了解 Agents 的作用。"
            },
            {
                title: "任务 3.2：选择有效的提示工程技术",
                desc: "描述提示工程概念和结构（上下文、指令、否定提示）。了解方法（思维链、零样本、少样本）。了解最佳实践（实验、防护机制、简洁性）。定义潜在风险（暴露、投毒、劫持、越狱）。"
            },
            {
                title: "任务 3.3：描述基础模型的训练和微调过程",
                desc: "描述训练关键要素（预训练、微调、持续预训练）。定义微调方法（指令优化、领域适应、迁移学习）。描述数据准备（策管、调整大小、标记、RLHF）。"
            },
            {
                title: "任务 3.4：描述评估基础模型性能的方法",
                desc: "了解评估方法（人工评估、基准数据集）。确定相关指标（ROUGE, BLEU, BERTScore）。确定是否满足业务目标。"
            }
        ]
    },
    {
        title: "领域 4：负责任 AI 准则",
        weight: "14%",
        tasks: [
            {
                title: "任务 4.1：解释负责任 AI 系统的开发",
                desc: "确定特征（偏见、公平性、包容性、稳健性、安全性）。识别工具（Bedrock Guardrails）。了解负责任做法（环境、道德）。确定法律风险（IP 侵权、偏见输出、幻觉）。确定数据集特征（多样性、平衡）。了解偏差和方差影响。描述检测和监控工具（SageMaker Clarify, Model Monitor, A2I）。"
            },
            {
                title: "任务 4.2：了解模型透明且可解释的重要性",
                desc: "区分透明/可解释与不透明模型。了解识别工具（Model Cards、开源模型）。确定安全性与透明度的权衡。了解以人为本的设计原则。"
            }
        ]
    },
    {
        title: "领域 5：AI 解决方案的安全性、合规性和监管",
        weight: "14%",
        tasks: [
            {
                title: "任务 5.1：解释保护 AI 系统的方法",
                desc: "确定 AWS 安全服务（IAM, 加密, Macie, PrivateLink, 责任共担模式）。了解数据来源引用（数据沿袭, Model Cards）。描述安全数据工程最佳实践。了解安全和隐私注意事项（威胁检测、提示注入、加密）。"
            },
            {
                title: "任务 5.2：了解适用于 AI 系统的监管和合规性法规",
                desc: "确定合规标准（ISO, SOC, 算法问责）。确定 AWS 合规服务（Config, Inspector, Audit Manager, Artifact, CloudTrail, Trusted Advisor）。描述数据监管策略（生命周期、日志、驻留）。描述遵循监管协议的流程。"
            }
        ]
    }
];

function loadExamGuide() {
    const container = document.getElementById('guide-content');
    // Force reload every time to ensure updates are seen, or at least check if it's actually empty of content elements
    // Removing the check "if (container.innerHTML.trim() !== '') return;" to force render if it looks empty or just to be safe.
    
    container.innerHTML = examGuideData.map((domain, index) => `
        <div class="guide-section">
            <div class="guide-section-header" onclick="toggleGuideSection(this)">
                <h3>${domain.title}</h3>
                <span class="domain-weight">${domain.weight}</span>
            </div>
            <div class="guide-section-body" ${index === 0 ? 'style="display:block;"' : ''}>
                <ul class="task-list">
                    ${domain.tasks.map(task => `
                        <li>
                            <span class="task-title">${task.title}</span>
                            <span class="task-desc">${task.desc}</span>
                        </li>
                    `).join('')}
                </ul>
            </div>
        </div>
    `).join('');
}

function toggleGuideSection(header) {
    const body = header.nextElementSibling;
    const isOpen = body.style.display === 'block';
    
    // Close all others (optional, accordion style)
    // document.querySelectorAll('.guide-section-body').forEach(el => el.style.display = 'none');
    
    body.style.display = isOpen ? 'none' : 'block';
}

// Exam Mode
function initExamPreview() {
    document.getElementById('exam-intro').style.display = 'block';
    document.getElementById('exam-interface').style.display = 'none';
    document.getElementById('exam-result').style.display = 'none';
}

function startExam() {
    document.getElementById('exam-intro').style.display = 'none';
    document.getElementById('exam-result').style.display = 'none';
    document.getElementById('exam-interface').style.display = 'block';
    
    // Filter standard questions (must have options and be non-empty)
    const validQuestions = allQuestions.filter(q => q.options && Object.keys(q.options).length > 0 && q.question && q.question.trim().length > 0);
    
    // Separate by type
    const multiChoicePool = validQuestions.filter(q => q.answer.length > 1);
    const singleChoicePool = validQuestions.filter(q => q.answer.length === 1);
    
    // Config: 65 Total
    // Multi: ~20% -> 13 (Range 10-16). Let's pick 13.
    // Single: The rest -> 52.
    const multiCount = 13;
    const singleCount = 65 - multiCount; // 52
    
    // Shuffle and slice
    const shuffledMulti = multiChoicePool.sort(() => 0.5 - Math.random()).slice(0, multiCount);
    const shuffledSingle = singleChoicePool.sort(() => 0.5 - Math.random()).slice(0, singleCount);
    
    // Combine and shuffle again
    examQuestions = [...shuffledMulti, ...shuffledSingle].sort(() => 0.5 - Math.random());
    
    // Fallback if not enough questions (just use what we have up to 65)
    if (examQuestions.length < 65) {
        // If pools were small, fill with whatever unique valid questions are left, or just use what we have
        const usedIds = new Set(examQuestions.map(q => q.id));
        const remaining = validQuestions.filter(q => !usedIds.has(q.id));
        const needed = 65 - examQuestions.length;
        if (remaining.length > 0) {
            examQuestions.push(...remaining.slice(0, needed));
        }
        // Shuffle final
        examQuestions.sort(() => 0.5 - Math.random());
    }
    
    const list = document.getElementById('exam-questions-list');
    list.innerHTML = examQuestions.map((q, idx) => {
        const isMulti = q.answer.length > 1;
        const typeLabel = isMulti ? 
            '<span style="background:#fef3c7; color:#d97706; padding:2px 8px; border-radius:4px; font-size:0.7em; font-weight:bold; margin-right:8px; vertical-align:middle;">多项选择</span>' : 
            '<span style="background:#e0f2fe; color:#0369a1; padding:2px 8px; border-radius:4px; font-size:0.7em; font-weight:bold; margin-right:8px; vertical-align:middle;">单项选择</span>';
            
        // Clean hint text
        const cleanQuestion = q.question.replace(/（选择.*项。）/g, '').replace(/\(Select .* options.\)/g, '');

        return `
        <div class="question-card" id="exam-q-${idx}" style="padding:25px;">
            <div class="question-text" style="font-size:1.1rem; margin-bottom:15px;">
                ${typeLabel} ${idx + 1}. ${cleanQuestion.replace(/\n/g, '<br>')}
            </div>
            <ul class="options-list">
                ${Object.entries(q.options).map(([key, val]) => `
                    <li>
                        <label class="option-btn" style="display:flex; align-items:center; cursor:pointer;">
                            <input type="${isMulti ? 'checkbox' : 'radio'}" name="exam-q-${idx}" value="${key}" onchange="markExamAnswer(${idx}, '${key}', ${isMulti})" style="margin-right:15px; width:18px; height:18px;">
                            <div><strong style="margin-right:5px;">${key}.</strong> ${val}</div>
                        </label>
                    </li>
                `).join('')}
            </ul>
        </div>
    `}).join('');
    
    examAnswers = {};
    startTimer(90 * 60);
}

function markExamAnswer(idx, val, isMulti) {
    if (isMulti) {
        // Handle multiple choice (checkbox)
        let currentAns = examAnswers[idx] || "";
        const inputs = document.querySelectorAll(`input[name="exam-q-${idx}"]:checked`);
        // Sort keys to match answer format (e.g. "BC")
        const selected = Array.from(inputs).map(i => i.value).sort().join('');
        examAnswers[idx] = selected;
    } else {
        // Handle single choice (radio)
        examAnswers[idx] = val;
    }
    
    document.getElementById('exam-progress').innerText = `${Object.keys(examAnswers).filter(k => examAnswers[k] && examAnswers[k].length > 0).length}/${examQuestions.length}`;
    
    // Visual feedback
    const card = document.getElementById(`exam-q-${idx}`);
    card.style.borderColor = '#0ea5e9';
    card.style.backgroundColor = '#f0f9ff';
}

function startTimer(seconds) {
    clearInterval(examTimerInterval);
    const display = document.getElementById('exam-timer');
    let remaining = seconds;
    
    display.style.color = '#334155';
    
    examTimerInterval = setInterval(() => {
        remaining--;
        const m = Math.floor(remaining / 60);
        const s = remaining % 60;
        display.innerText = `${m}:${s < 10 ? '0' : ''}${s}`;
        
        if (remaining < 300) display.style.color = '#ef4444'; // Red warning for last 5 mins
        
        if (remaining <= 0) submitExam();
    }, 1000);
}

function submitExam() {
    clearInterval(examTimerInterval);
    let correctCount = 0;
    
    examQuestions.forEach((q, idx) => {
        const userAns = examAnswers[idx];
        // Strict equality check: 'AC' === 'AC' (Partial 'A' != 'AC')
        if (userAns === q.answer) correctCount++;
    });
    
    const score = Math.round((correctCount / examQuestions.length) * 1000);
    const passed = score >= 700;
    
    document.getElementById('exam-interface').style.display = 'none';
    const resultDiv = document.getElementById('exam-result');
    resultDiv.style.display = 'block';
    
    document.getElementById('score-display').innerText = score;
    document.getElementById('score-display').style.color = passed ? '#22c55e' : '#ef4444';
    document.getElementById('score-display').style.borderColor = passed ? '#dcfce7' : '#fee2e2';
    
    document.getElementById('exam-status').innerHTML = passed ? 
        '<h2 style="color:#166534; margin:0;">恭喜通过!</h2><p>您已达到 AWS 认证标准。</p>' : 
        '<h2 style="color:#991b1b; margin:0;">未通过</h2><p>请继续加油，建议复习错题。</p>';
        
    // Create review list (wrong questions only)
    let reviewHtml = '<div style="margin-top:40px; text-align:left;"><h3>错题回顾</h3>';
    examQuestions.forEach((q, idx) => {
        const typeLabel = (q.answer.length > 1) ? 
            '<span style="background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; font-size:0.8em; margin-right:5px;">多选</span>' : 
            '<span style="background:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:4px; font-size:0.8em; margin-right:5px;">单选</span>';

        const userAns = examAnswers[idx];
        if (userAns !== q.answer) {
            addToMistakes(q.id); // Auto add to mistakes
            reviewHtml += `
                <div style="background:white; border:1px solid #fee2e2; padding:20px; border-radius:8px; margin-bottom:15px;">
                    <div style="margin-bottom:10px;">
                        ${typeLabel} <strong>Q${idx+1}:</strong> ${q.question}
                    </div>
                    <div style="color:#ef4444;">您的答案: ${userAns || '未作答'}</div>
                    <div style="color:#22c55e;">正确答案: ${q.answer}</div>
                    <div style="margin-top:10px; font-size:0.9em; color:#64748b;">${q.explanation || ''}</div>
                </div>
            `;
        }
    });
    reviewHtml += '</div>';
    
    const breakdown = document.createElement('div');
    breakdown.innerHTML = reviewHtml;
    resultDiv.appendChild(breakdown);
}

function restartExam() {
    startExam();
}
