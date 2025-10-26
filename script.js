
        let nfeData = null;
        let products = [];
        let currentFileType = null;
        
        // Initialize
        document.addEventListener('DOMContentLoaded', function() {
            const uploadArea = document.getElementById('uploadArea');
            const fileInput = document.getElementById('fileInput');
            
            uploadArea.addEventListener('click', () => fileInput.click());
            
            uploadArea.addEventListener('dragover', (e) => {
                e.preventDefault();
                uploadArea.classList.add('dragover');
            });
            
            uploadArea.addEventListener('dragleave', () => {
                uploadArea.classList.remove('dragover');
            });
            
            uploadArea.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadArea.classList.remove('dragover');
                const file = e.dataTransfer.files[0];
                if (file) handleFile(file);
            });
            
            fileInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) handleFile(file);
            });
            
            // Controle do scroll hint para mobile
            const tableContainer = document.querySelector('.products-table-container');
            const scrollHint = document.getElementById('scrollHint');
            
            if (tableContainer && scrollHint) {
                tableContainer.addEventListener('scroll', function() {
                    if (this.scrollLeft > 50) {
                        scrollHint.classList.add('hidden');
                    }
                });
                
                // Esconder hint após 5 segundos automaticamente
                setTimeout(() => {
                    if (scrollHint) {
                        scrollHint.classList.add('hidden');
                    }
                }, 5000);
            }
        });

        function handleFile(file) {
            const extension = file.name.split('.').pop().toLowerCase();
            currentFileType = extension;
            
            showLoading();
            
            setTimeout(() => {
                switch(extension) {
                    case 'xml':
                        processXML(file);
                        break;
                    case 'xlsx':
                    case 'xls':
                        processExcel(file);
                        break;
                    case 'csv':
                        processCSV(file);
                        break;
                    case 'txt':
                        processTXT(file);
                        break;
                    case 'doc':
                    case 'docx':
                        processDOC(file);
                        break;
                    case 'png':
                    case 'jpg':
                    case 'jpeg':
                        processImage(file);
                        break;
                    default:
                        hideLoading();
                        showNotification('Formato de arquivo não suportado!', 'danger');
                }
            }, 500);
        }

        function processXML(file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const parser = new DOMParser();
                    const xmlDoc = parser.parseFromString(e.target.result, 'text/xml');
                    
                    // Check for parsing errors
                    const parserError = xmlDoc.querySelector('parsererror');
                    if (parserError) {
                        throw new Error('Erro ao analisar XML');
                    }
                    
                    // Extract NFe data
                    const ide = xmlDoc.querySelector('ide');
                    const emit = xmlDoc.querySelector('emit');
                    const dest = xmlDoc.querySelector('dest');
                    const total = xmlDoc.querySelector('total ICMSTot');
                    
                    nfeData = {
                        tipo: 'XML NFe',
                        numero: getTextContent(ide, 'nNF') || 'N/A',
                        serie: getTextContent(ide, 'serie') || 'N/A',
                        dataEmissao: getTextContent(ide, 'dhEmi') || 'N/A',
                        emitente: getTextContent(emit, 'xNome') || 'N/A',
                        emitenteCNPJ: getTextContent(emit, 'CNPJ') || 'N/A',
                        destinatario: getTextContent(dest, 'xNome') || 'N/A',
                        valorTotal: parseFloat(getTextContent(total, 'vNF') || '0')
                    };
                    
                    // Extract products
                    const dets = xmlDoc.querySelectorAll('det');
                    products = [];
                    
                    dets.forEach((det, index) => {
                        const prod = det.querySelector('prod');
                        const imposto = det.querySelector('imposto');
                        
                        // Extrair tributos
                        const icms = imposto?.querySelector('ICMS');
                        const ipi = imposto?.querySelector('IPI');
                        const pis = imposto?.querySelector('PIS');
                        const cofins = imposto?.querySelector('COFINS');
                        
                        // Obter alíquotas de ICMS (pode estar em várias tags diferentes)
                        let icmsAliq = 0;
                        if (icms) {
                            icmsAliq = parseFloat(
                                getTextContent(icms, 'pICMS') || 
                                getTextContent(icms, 'pICMSST') || 
                                getTextContent(icms, 'pRedBC') || 
                                '0'
                            );
                        }
                        
                        // Obter alíquota de IPI
                        let ipiAliq = 0;
                        if (ipi) {
                            ipiAliq = parseFloat(getTextContent(ipi, 'pIPI') || '0');
                        }
                        
                        // Obter alíquota de PIS
                        let pisAliq = 0;
                        if (pis) {
                            pisAliq = parseFloat(
                                getTextContent(pis, 'pPIS') || 
                                getTextContent(pis, 'pPISST') || 
                                '0'
                            );
                        }
                        
                        // Obter alíquota de COFINS
                        let cofinsAliq = 0;
                        if (cofins) {
                            cofinsAliq = parseFloat(
                                getTextContent(cofins, 'pCOFINS') || 
                                getTextContent(cofins, 'pCOFINSST') || 
                                '0'
                            );
                        }
                        
                        const valorUnitario = parseFloat(getTextContent(prod, 'vUnCom') || '0');
                        
                        // Calcular custo real incluindo tributos não recuperáveis
                        // IPI geralmente é adicionado ao custo
                        const custoReal = valorUnitario * (1 + (ipiAliq / 100));
                        
                        products.push({
                            index: index + 1,
                            codigo: getTextContent(prod, 'cProd') || '',
                            nome: getTextContent(prod, 'xProd') || '',
                            ean: getTextContent(prod, 'cEAN') || '',
                            ncm: getTextContent(prod, 'NCM') || '',
                            quantidade: parseFloat(getTextContent(prod, 'qCom') || '0'),
                            unidade: getTextContent(prod, 'uCom') || '',
                            valorUnitario: valorUnitario,
                            valorTotal: parseFloat(getTextContent(prod, 'vProd') || '0'),
                            // Tributos
                            icmsAliq: icmsAliq,
                            ipiAliq: ipiAliq,
                            pisAliq: pisAliq,
                            cofinsAliq: cofinsAliq,
                            custoReal: custoReal,
                            // Cálculos de venda
                            precoVenda: 0,
                            markup: 0,
                            margem: 0,
                            lucro: 0
                        });
                    });
                    
                    displayData();
                    hideLoading();
                    showNotification('XML processado com sucesso!', 'success');
                    
                } catch (error) {
                    hideLoading();
                    showNotification('Erro ao processar XML: ' + error.message, 'danger');
                    console.error(error);
                }
            };
            reader.readAsText(file);
        }

        function processExcel(file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                    const jsonData = XLSX.utils.sheet_to_json(firstSheet);
                    
                    nfeData = {
                        tipo: 'Excel',
                        arquivo: file.name,
                        planilha: workbook.SheetNames[0],
                        totalLinhas: jsonData.length,
                        dataImportacao: new Date().toISOString()
                    };
                    
                    products = jsonData.map((row, index) => {
                        const valorUnitario = parseFloat(row['Custo Unitário'] || row['custo'] || row['valor'] || '0');
                        const icmsAliq = parseFloat(row['ICMS %'] || row['icms'] || '0');
                        const ipiAliq = parseFloat(row['IPI %'] || row['ipi'] || '0');
                        const pisAliq = parseFloat(row['PIS %'] || row['pis'] || '0');
                        const cofinsAliq = parseFloat(row['COFINS %'] || row['cofins'] || '0');
                        const custoReal = valorUnitario * (1 + (ipiAliq / 100));
                        
                        return {
                            index: index + 1,
                            codigo: row['Código'] || row['codigo'] || row['code'] || '',
                            nome: row['Produto'] || row['produto'] || row['nome'] || row['Descrição'] || '',
                            ean: row['EAN'] || row['ean'] || '',
                            ncm: row['NCM'] || row['ncm'] || '',
                            quantidade: parseFloat(row['Quantidade'] || row['quantidade'] || row['qtd'] || '1'),
                            unidade: row['Unidade'] || row['unidade'] || row['un'] || 'UN',
                            valorUnitario: valorUnitario,
                            valorTotal: parseFloat(row['Custo Total'] || row['total'] || '0'),
                            icmsAliq: icmsAliq,
                            ipiAliq: ipiAliq,
                            pisAliq: pisAliq,
                            cofinsAliq: cofinsAliq,
                            custoReal: custoReal,
                            precoVenda: parseFloat(row['Preço Venda'] || row['preco'] || '0'),
                            markup: 0,
                            margem: 0,
                            lucro: 0
                        };
                    });
                    
                    // Calculate initial values
                    products.forEach((p, i) => {
                        if (p.valorTotal === 0 && p.valorUnitario > 0) {
                            p.valorTotal = p.valorUnitario * p.quantidade;
                        }
                        if (p.precoVenda > 0) {
                            updateProduct(i, p.precoVenda);
                        }
                    });
                    
                    displayData();
                    hideLoading();
                    showNotification('Excel processado com sucesso!', 'success');
                    
                } catch (error) {
                    hideLoading();
                    showNotification('Erro ao processar Excel: ' + error.message, 'danger');
                    console.error(error);
                }
            };
            reader.readAsArrayBuffer(file);
        }

        function processCSV(file) {
            Papa.parse(file, {
                header: true,
                skipEmptyLines: true,
                complete: function(results) {
                    try {
                        nfeData = {
                            tipo: 'CSV',
                            arquivo: file.name,
                            totalLinhas: results.data.length,
                            dataImportacao: new Date().toISOString()
                        };
                        
                        products = results.data.map((row, index) => {
                            const valorUnitario = parseFloat(row['Custo Unitário'] || row['custo'] || row['valor'] || '0');
                            const icmsAliq = parseFloat(row['ICMS %'] || row['icms'] || '0');
                            const ipiAliq = parseFloat(row['IPI %'] || row['ipi'] || '0');
                            const pisAliq = parseFloat(row['PIS %'] || row['pis'] || '0');
                            const cofinsAliq = parseFloat(row['COFINS %'] || row['cofins'] || '0');
                            const custoReal = valorUnitario * (1 + (ipiAliq / 100));
                            
                            return {
                                index: index + 1,
                                codigo: row['Código'] || row['codigo'] || row['code'] || '',
                                nome: row['Produto'] || row['produto'] || row['nome'] || row['Descrição'] || '',
                                ean: row['EAN'] || row['ean'] || '',
                                ncm: row['NCM'] || row['ncm'] || '',
                                quantidade: parseFloat(row['Quantidade'] || row['quantidade'] || row['qtd'] || '1'),
                                unidade: row['Unidade'] || row['unidade'] || row['un'] || 'UN',
                                valorUnitario: valorUnitario,
                                valorTotal: parseFloat(row['Custo Total'] || row['total'] || '0'),
                                icmsAliq: icmsAliq,
                                ipiAliq: ipiAliq,
                                pisAliq: pisAliq,
                                cofinsAliq: cofinsAliq,
                                custoReal: custoReal,
                                precoVenda: parseFloat(row['Preço Venda'] || row['preco'] || '0'),
                                markup: 0,
                                margem: 0,
                                lucro: 0
                            };
                        });
                        
                        // Calculate initial values
                        products.forEach((p, i) => {
                            if (p.valorTotal === 0 && p.valorUnitario > 0) {
                                p.valorTotal = p.valorUnitario * p.quantidade;
                            }
                            if (p.precoVenda > 0) {
                                updateProduct(i, p.precoVenda);
                            }
                        });
                        
                        displayData();
                        hideLoading();
                        showNotification('CSV processado com sucesso!', 'success');
                        
                    } catch (error) {
                        hideLoading();
                        showNotification('Erro ao processar CSV: ' + error.message, 'danger');
                        console.error(error);
                    }
                },
                error: function(error) {
                    hideLoading();
                    showNotification('Erro ao processar CSV: ' + error.message, 'danger');
                }
            });
        }

        function processTXT(file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                const content = e.target.result;
                
                nfeData = {
                    tipo: 'TXT',
                    arquivo: file.name,
                    tamanho: (file.size / 1024).toFixed(2) + ' KB',
                    linhas: content.split('\n').length,
                    dataImportacao: new Date().toISOString(),
                    preview: content.substring(0, 500)
                };
                
                products = [];
                
                displayData();
                hideLoading();
                showNotification('TXT carregado com sucesso!', 'info');
            };
            reader.readAsText(file);
        }

        function processDOC(file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                mammoth.extractRawText({ arrayBuffer: e.target.result })
                    .then(function(result) {
                        const content = result.value;
                        
                        nfeData = {
                            tipo: 'DOC/DOCX',
                            arquivo: file.name,
                            tamanho: (file.size / 1024).toFixed(2) + ' KB',
                            palavras: content.split(/\s+/).length,
                            dataImportacao: new Date().toISOString(),
                            preview: content.substring(0, 500)
                        };
                        
                        products = [];
                        
                        displayData();
                        hideLoading();
                        showNotification('Documento processado com sucesso!', 'info');
                    })
                    .catch(function(error) {
                        hideLoading();
                        showNotification('Erro ao processar documento: ' + error.message, 'danger');
                    });
            };
            reader.readAsArrayBuffer(file);
        }

        function processImage(file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                nfeData = {
                    tipo: 'Imagem',
                    arquivo: file.name,
                    formato: file.type,
                    tamanho: (file.size / 1024).toFixed(2) + ' KB',
                    dataImportacao: new Date().toISOString(),
                    imageData: e.target.result
                };
                
                products = [];
                
                displayData();
                hideLoading();
                showNotification('Imagem carregada com sucesso!', 'info');
            };
            reader.readAsDataURL(file);
        }

        function displayData() {
            document.getElementById('uploadCard').style.display = 'none';
            document.getElementById('nfeInfoSection').style.display = 'block';
            
            renderFileInfo();
            renderProducts();
            updateProgress();
            updateSummary();
        }

        function renderFileInfo() {
            const container = document.getElementById('fileInfoContent');
            let html = '';
            
            if (nfeData.tipo === 'XML NFe') {
                html = `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Número NFe:</span>
                        <span>${nfeData.numero}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Série:</span>
                        <span>${nfeData.serie}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Data Emissão:</span>
                        <span>${formatDate(nfeData.dataEmissao)}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Emitente:</span>
                        <span>${nfeData.emitente}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">CNPJ:</span>
                        <span>${formatCNPJ(nfeData.emitenteCNPJ)}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Destinatário:</span>
                        <span>${nfeData.destinatario}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Valor Total:</span>
                        <span>${formatCurrency(nfeData.valorTotal)}</span>
                    </div>
                `;
            } else if (nfeData.tipo === 'Imagem') {
                html = `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Arquivo:</span>
                        <span>${nfeData.arquivo}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Formato:</span>
                        <span>${nfeData.formato}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Tamanho:</span>
                        <span>${nfeData.tamanho}</span>
                    </div>
                    <div class="has-text-centered mt-4">
                        <img src="${nfeData.imageData}" class="image-preview" alt="Preview">
                    </div>
                `;
            } else if (nfeData.tipo === 'TXT' || nfeData.tipo === 'DOC/DOCX') {
                html = `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Arquivo:</span>
                        <span>${nfeData.arquivo}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Tamanho:</span>
                        <span>${nfeData.tamanho}</span>
                    </div>
                    ${nfeData.linhas ? `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Linhas:</span>
                        <span>${nfeData.linhas}</span>
                    </div>
                    ` : ''}
                    ${nfeData.palavras ? `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Palavras:</span>
                        <span>${nfeData.palavras}</span>
                    </div>
                    ` : ''}
                    ${nfeData.preview ? `
                    <div class="mt-4">
                        <strong>Preview:</strong>
                        <div class="text-preview">${nfeData.preview}${nfeData.preview.length >= 500 ? '...' : ''}</div>
                    </div>
                    ` : ''}
                `;
            } else {
                html = `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Tipo:</span>
                        <span>${nfeData.tipo}</span>
                    </div>
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Arquivo:</span>
                        <span>${nfeData.arquivo}</span>
                    </div>
                    ${nfeData.planilha ? `
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Planilha:</span>
                        <span>${nfeData.planilha}</span>
                    </div>
                    ` : ''}
                    <div class="nfe-info-item">
                        <span class="nfe-info-label">Total de Linhas:</span>
                        <span>${nfeData.totalLinhas || products.length}</span>
                    </div>
                `;
            }
            
            container.innerHTML = html;
        }

        function renderProducts() {
            const tbody = document.getElementById('productsTableBody');
            tbody.innerHTML = '';
            
            if (products.length === 0) {
                tbody.innerHTML = '<tr><td colspan="14" class="has-text-centered">Nenhum produto encontrado neste arquivo</td></tr>';
                return;
            }
            
            products.forEach((product, index) => {
                const row = document.createElement('tr');
                row.className = product.precoVenda > 0 ? 'completed' : '';
                
                let markupBadge = '';
                if (product.precoVenda > 0) {
                    const badgeClass = product.markup > 50 ? 'positive' : product.markup > 20 ? 'neutral' : 'negative';
                    markupBadge = `<span class="calc-badge ${badgeClass}">${product.markup.toFixed(1)}%</span>`;
                }
                
                let margemBadge = '';
                if (product.precoVenda > 0) {
                    const badgeClass = product.margem > 30 ? 'positive' : product.margem > 15 ? 'neutral' : 'negative';
                    margemBadge = `<span class="calc-badge ${badgeClass}">${product.margem.toFixed(1)}%</span>`;
                }
                
                row.innerHTML = `
                    <td><strong>${product.index}</strong></td>
                    <td>${product.codigo}</td>
                    <td>
                        <strong>${product.nome}</strong><br>
                        <small class="has-text-grey">
                            ${product.ean ? 'EAN: ' + product.ean : ''} 
                            ${product.ncm ? '| NCM: ' + product.ncm : ''}
                        </small>
                    </td>
                    <td>${product.quantidade} ${product.unidade}</td>
                    <td>${formatCurrency(product.valorUnitario)}</td>
                    <td><small>${product.icmsAliq ? product.icmsAliq.toFixed(2) + '%' : '-'}</small></td>
                    <td><small>${product.ipiAliq ? product.ipiAliq.toFixed(2) + '%' : '-'}</small></td>
                    <td><small>${product.pisAliq ? product.pisAliq.toFixed(2) + '%' : '-'}</small></td>
                    <td><small>${product.cofinsAliq ? product.cofinsAliq.toFixed(2) + '%' : '-'}</small></td>
                    <td><strong>${formatCurrency(product.custoReal)}</strong></td>
                    <td class="price-cell ${product.precoVenda > 0 ? 'price-cell-highlight' : ''}">
                        <input 
                            type="number" 
                            class="product-input ${product.precoVenda > 0 ? 'filled' : ''}" 
                            value="${product.precoVenda > 0 ? product.precoVenda.toFixed(2) : ''}"
                            step="0.01"
                            min="0"
                            placeholder="R$ 0,00"
                            onchange="updateProduct(${index}, this.value)"
                            title="💰 Digite o preço de venda do produto"
                            aria-label="Preço de venda"
                        >
                        <span class="print-value">${product.precoVenda > 0 ? formatCurrency(product.precoVenda) : '-'}</span>
                    </td>
                    <td>${markupBadge}</td>
                    <td>${margemBadge}</td>
                    <td>${product.precoVenda > 0 ? formatCurrency(product.lucro) : '-'}</td>
                `;
                
                tbody.appendChild(row);
            });
        }

        function updateProduct(index, precoVenda) {
            const product = products[index];
            product.precoVenda = parseFloat(precoVenda) || 0;
            
            // Usar custo real (que já inclui IPI) para os cálculos
            const custoBase = product.custoReal || product.valorUnitario;
            
            if (product.precoVenda > 0 && custoBase > 0) {
                // Markup = ((Preço Venda - Custo Real) / Custo Real) * 100
                product.markup = ((product.precoVenda - custoBase) / custoBase) * 100;
                
                // Margem = ((Preço Venda - Custo Real) / Preço Venda) * 100
                product.margem = ((product.precoVenda - custoBase) / product.precoVenda) * 100;
                
                // Lucro = Preço Venda - Custo Real
                product.lucro = product.precoVenda - custoBase;
            } else {
                product.markup = 0;
                product.margem = 0;
                product.lucro = 0;
            }

            renderProducts();
            updateProgress();
            updateSummary();
        }

        function updateProgress() {
            const total = products.length;
            const filled = products.filter(p => p.precoVenda > 0).length;
            const percentage = total > 0 ? (filled / total) * 100 : 0;

            document.getElementById('progressText').textContent = `${filled} de ${total} produtos`;
            document.getElementById('progressBar').style.width = percentage + '%';
            document.getElementById('progressBar').textContent = percentage.toFixed(0) + '%';
        }

        function updateSummary() {
            const totalProducts = products.length;
            const totalCost = products.reduce((sum, p) => sum + p.valorTotal, 0);
            const totalRevenue = products.reduce((sum, p) => sum + (p.precoVenda * p.quantidade), 0);
            const totalProfit = totalRevenue - totalCost;
            
            const productsWithPrice = products.filter(p => p.precoVenda > 0);
            const avgMargin = productsWithPrice.length > 0 
                ? productsWithPrice.reduce((sum, p) => sum + p.margem, 0) / productsWithPrice.length 
                : 0;
            const avgMarkup = productsWithPrice.length > 0 
                ? productsWithPrice.reduce((sum, p) => sum + p.markup, 0) / productsWithPrice.length 
                : 0;

            document.getElementById('summaryTotalProducts').textContent = totalProducts;
            document.getElementById('summaryTotalCost').textContent = formatCurrency(totalCost);
            document.getElementById('summaryTotalRevenue').textContent = formatCurrency(totalRevenue);
            document.getElementById('summaryTotalProfit').textContent = formatCurrency(totalProfit);
            document.getElementById('summaryAvgMargin').textContent = avgMargin.toFixed(2) + '%';
            document.getElementById('summaryAvgMarkup').textContent = avgMarkup.toFixed(2) + '%';
        }

        function applyMarkupToAll() {
            if (products.length === 0) {
                showNotification('Nenhum produto disponível!', 'warning');
                return;
            }
            
            const markup = prompt('Digite o percentual de markup a ser aplicado a todos os produtos (ex: 30 para 30%):');
            if (markup === null) return;

            const markupValue = parseFloat(markup);
            if (isNaN(markupValue) || markupValue < 0) {
                showNotification('Valor de markup inválido!', 'danger');
                return;
            }

            products.forEach((product, index) => {
                // Usar custo real para calcular
                const custoBase = product.custoReal || product.valorUnitario;
                // Preço Venda = Custo Real * (1 + Markup/100)
                const precoVenda = custoBase * (1 + markupValue / 100);
                updateProduct(index, precoVenda.toFixed(2));
            });

            showNotification(`Markup de ${markupValue}% aplicado a todos os produtos!`, 'success');
        }

        function calculatePriceWithTax() {
            if (products.length === 0) {
                showNotification('Nenhum produto disponível!', 'warning');
                return;
            }
            
            const margemDesejada = prompt(
                'Digite a MARGEM DE LUCRO desejada após impostos (ex: 30 para 30%):\n\n' +
                'Este cálculo considera:\n' +
                '• Custo do produto + IPI\n' +
                '• ICMS, PIS e COFINS que você pagará na venda\n' +
                '• Margem líquida desejada\n\n' +
                'Fórmula: Preço = Custo Real / (1 - (Impostos % + Margem %) / 100)'
            );
            
            if (margemDesejada === null) return;

            const margem = parseFloat(margemDesejada);
            if (isNaN(margem) || margem < 0 || margem >= 100) {
                showNotification('Margem inválida! Use um valor entre 0 e 99.', 'danger');
                return;
            }

            let produtosCalculados = 0;
            
            products.forEach((product, index) => {
                const custoBase = product.custoReal || product.valorUnitario;
                
                // Soma dos impostos sobre venda (ICMS + PIS + COFINS)
                const impostosSobreVenda = (product.icmsAliq || 0) + (product.pisAliq || 0) + (product.cofinsAliq || 0);
                
                // Calcular preço de venda considerando margem e impostos
                // Preço = Custo / (1 - (Impostos + Margem) / 100)
                const divisor = 1 - ((impostosSobreVenda + margem) / 100);
                
                if (divisor > 0) {
                    const precoVenda = custoBase / divisor;
                    updateProduct(index, precoVenda.toFixed(2));
                    produtosCalculados++;
                } else {
                    console.warn(`Produto ${product.codigo}: Impostos + Margem >= 100%, não é possível calcular preço.`);
                }
            });

            if (produtosCalculados > 0) {
                showNotification(
                    `Preços calculados para ${produtosCalculados} produto(s) com margem líquida de ${margem}%!`, 
                    'success'
                );
            } else {
                showNotification('Não foi possível calcular os preços. Verifique os valores.', 'warning');
            }
        }

        function saveProducts() {
            const dataToSave = {
                fileInfo: nfeData,
                products: products,
                exportDate: new Date().toISOString()
            };

            const blob = new Blob([JSON.stringify(dataToSave, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `dados_${currentFileType}_${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);

            showNotification('Dados salvos com sucesso!', 'success');
        }

        function exportToExcel() {
            if (products.length === 0) {
                showNotification('Não há produtos para exportar!', 'warning');
                return;
            }

            // Prepare data
            const data = products.map(p => ({
                'Item': p.index,
                'Código': p.codigo,
                'Produto': p.nome,
                'EAN': p.ean,
                'NCM': p.ncm,
                'Quantidade': p.quantidade,
                'Unidade': p.unidade,
                'Custo Unitário': p.valorUnitario.toFixed(2),
                'ICMS %': p.icmsAliq ? p.icmsAliq.toFixed(2) : '',
                'IPI %': p.ipiAliq ? p.ipiAliq.toFixed(2) : '',
                'PIS %': p.pisAliq ? p.pisAliq.toFixed(2) : '',
                'COFINS %': p.cofinsAliq ? p.cofinsAliq.toFixed(2) : '',
                'Custo Real': p.custoReal.toFixed(2),
                'Custo Total': p.valorTotal.toFixed(2),
                'Preço Venda': p.precoVenda > 0 ? p.precoVenda.toFixed(2) : '',
                'Markup (%)': p.precoVenda > 0 ? p.markup.toFixed(2) : '',
                'Margem (%)': p.precoVenda > 0 ? p.margem.toFixed(2) : '',
                'Lucro Unitário': p.precoVenda > 0 ? p.lucro.toFixed(2) : ''
            }));

            // Create workbook
            const ws = XLSX.utils.json_to_sheet(data);
            
            // Set column widths
            ws['!cols'] = [
                { wch: 6 },  // Item
                { wch: 12 }, // Código
                { wch: 40 }, // Produto
                { wch: 15 }, // EAN
                { wch: 10 }, // NCM
                { wch: 10 }, // Quantidade
                { wch: 10 }, // Unidade
                { wch: 15 }, // Custo Unitário
                { wch: 10 }, // ICMS
                { wch: 10 }, // IPI
                { wch: 10 }, // PIS
                { wch: 10 }, // COFINS
                { wch: 15 }, // Custo Real
                { wch: 15 }, // Custo Total
                { wch: 15 }, // Preço Venda
                { wch: 12 }, // Markup
                { wch: 12 }, // Margem
                { wch: 15 }  // Lucro
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Produtos");

            // Download
            const fileName = `export_${currentFileType}_${new Date().toISOString().split('T')[0]}.xlsx`;
            XLSX.writeFile(wb, fileName);

            showNotification('Excel exportado com sucesso!', 'success');
        }

        function exportToCSV() {
            if (products.length === 0) {
                showNotification('Não há produtos para exportar!', 'warning');
                return;
            }

            // Header
            let csv = 'Item;Código;Produto;EAN;NCM;Quantidade;Unidade;Custo Unit.;ICMS %;IPI %;PIS %;COFINS %;Custo Real;Custo Total;Preço Venda;Markup (%);Margem (%);Lucro Unit.\n';

            // Data
            products.forEach(p => {
                csv += `${p.index};`;
                csv += `"${p.codigo}";`;
                csv += `"${p.nome}";`;
                csv += `"${p.ean}";`;
                csv += `"${p.ncm}";`;
                csv += `${p.quantidade};`;
                csv += `"${p.unidade}";`;
                csv += `${p.valorUnitario.toFixed(2)};`;
                csv += `${p.icmsAliq ? p.icmsAliq.toFixed(2) : ''};`;
                csv += `${p.ipiAliq ? p.ipiAliq.toFixed(2) : ''};`;
                csv += `${p.pisAliq ? p.pisAliq.toFixed(2) : ''};`;
                csv += `${p.cofinsAliq ? p.cofinsAliq.toFixed(2) : ''};`;
                csv += `${p.custoReal.toFixed(2)};`;
                csv += `${p.valorTotal.toFixed(2)};`;
                csv += `${p.precoVenda > 0 ? p.precoVenda.toFixed(2) : ''};`;
                csv += `${p.precoVenda > 0 ? p.markup.toFixed(2) : ''};`;
                csv += `${p.precoVenda > 0 ? p.margem.toFixed(2) : ''};`;
                csv += `${p.precoVenda > 0 ? p.lucro.toFixed(2) : ''}`;
                csv += '\n';
            });

            // Download
            const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `export_${currentFileType}_${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);

            showNotification('CSV exportado com sucesso!', 'success');
        }

        function resetImport() {
            if (confirm('Tem certeza que deseja fazer uma nova importação? Os dados atuais serão perdidos.')) {
                nfeData = null;
                products = [];
                currentFileType = null;
                document.getElementById('uploadCard').style.display = 'block';
                document.getElementById('nfeInfoSection').style.display = 'none';
                document.getElementById('fileInput').value = '';
            }
        }

        function printReport() {
            // Atualizar informações de impressão
            const now = new Date();
            document.getElementById('printDate').textContent = 
                `Impresso em: ${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR')}`;
            
            let footerInfo = '';
            if (nfeData) {
                if (nfeData.tipo === 'XML NFe') {
                    footerInfo = `NFe ${nfeData.numero} - Série ${nfeData.serie}`;
                } else {
                    footerInfo = `Arquivo: ${nfeData.arquivo} - Tipo: ${nfeData.tipo}`;
                }
            }
            document.getElementById('printFooterInfo').textContent = footerInfo;
            
            // Preparar visualização para impressão
            const originalTitle = document.title;
            document.title = `Relatorio_${currentFileType || 'NFe'}_${now.getTime()}`;
            
            // Forçar recalculo do layout
            window.setTimeout(function() {
                window.print();
                document.title = originalTitle;
            }, 250);
            
            showNotification('Preparando impressão...', 'info');
        }

        // Utility functions
        function getTextContent(parent, tagName) {
            if (!parent) return '';
            const element = parent.querySelector(tagName);
            return element ? element.textContent : '';
        }

        function formatCurrency(value) {
            return new Intl.NumberFormat('pt-BR', {
                style: 'currency',
                currency: 'BRL'
            }).format(value);
        }

        function formatCNPJ(cnpj) {
            if (!cnpj) return '';
            return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
        }

        function formatDate(dateString) {
            if (!dateString) return '';
            const date = new Date(dateString);
            return date.toLocaleDateString('pt-BR') + ' ' + date.toLocaleTimeString('pt-BR');
        }

        function showNotification(message, type = 'success') {
            const container = document.getElementById('notificationContainer');
            
            const notification = document.createElement('div');
            notification.className = `notification is-${type} notification-custom`;
            notification.innerHTML = `
                <button class="delete" onclick="this.parentElement.remove()"></button>
                <strong>${message}</strong>
            `;
            
            container.appendChild(notification);
            
            setTimeout(() => {
                notification.remove();
            }, 5000);
        }

        function showLoading() {
            document.getElementById('loadingOverlay').style.display = 'flex';
        }

        function hideLoading() {
            document.getElementById('loadingOverlay').style.display = 'none';
        }
    