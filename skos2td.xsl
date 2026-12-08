<xsl:stylesheet version="2.0"
	xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
	xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
  xmlns:skos="http://www.w3.org/2004/02/skos/core#"
  xmlns:dct="http://purl.org/dc/terms/"
>

<xsl:output method="text"/>

<xsl:variable name="skos-Concept">http://www.w3.org/2004/02/skos/core#Concept</xsl:variable>

<xsl:variable name="params" select="/ROOT/@params"/>

<xsl:key name="item" match="/ROOT/rdf:RDF/rdf:Description" use="@rdf:about|@rdf:nodeID"/>

<xsl:template match="*" mode="link">
  <xsl:variable name="id">
    <xsl:if test="$params='term'">
      <xsl:value-of select="replace(replace(lower-case(key('item',@rdf:resource|@rdf:about)/skos:prefLabel[1]),'[^a-zA-Z0-9]','-'),'-+','-')"/>
    </xsl:if>
  </xsl:variable>
  <xsl:choose>
    <xsl:when test="$id!=''">
      <xsl:value-of select="$id"/>
    </xsl:when>
    <xsl:otherwise>
      <xsl:value-of select="replace(@rdf:resource|@rdf:about,'^.*[#|/|:]([^#/:]+)$','$1')"/>
    </xsl:otherwise>
  </xsl:choose>
</xsl:template>

<xsl:template match="rdf:Description[rdf:type/@rdf:resource=$skos-Concept]">
  <xsl:variable name="localname"><xsl:apply-templates select="." mode="link"/></xsl:variable>
  <!-- Full list in one document-->
  <xsl:text># </xsl:text><xsl:value-of select="skos:prefLabel"/><xsl:text>&#xa;&#xa;</xsl:text>
  <xsl:value-of select="skos:definition"/>
  <xsl:text>&#xa;&#xa;</xsl:text>
  <!-- Document per concept -->
  <xsl:result-document href="{$localname}.md">
    <xsl:text>---&#xa;</xsl:text>
    <xsl:text>id: </xsl:text><xsl:value-of select="$localname"/><xsl:text>&#xa;</xsl:text>
    <xsl:for-each-group select="*" group-by="name()"><xsl:sort select="name()"/>
      <xsl:apply-templates select="current-group()[1]" mode="front-matter"/>
    </xsl:for-each-group>
    <xsl:text>---&#xa;</xsl:text>
    <xsl:for-each-group select="*" group-by="name()"><xsl:sort select="name()"/>
      <xsl:apply-templates select="current-group()[1]" mode="body"/>
    </xsl:for-each-group>
  </xsl:result-document>
</xsl:template>

<xsl:template match="rdf:Description">
  <!-- Failsafe -->
  <xsl:text>TODO (type: </xsl:text>
  <xsl:value-of select="rdf:type/@rdf:resource"/>
  <xsl:text>)&#xa;</xsl:text>
</xsl:template>

<xsl:template match="skos:prefLabel" mode="front-matter">
  <xsl:text>prefLabel: </xsl:text>
  <xsl:value-of select="."/>
  <xsl:text>&#xa;</xsl:text>
</xsl:template>

<xsl:template match="skos:related" mode="front-matter">
  <xsl:text>related: </xsl:text>
  <xsl:choose>
    <xsl:when test="count(current-group()) gt 1">
      <xsl:for-each select="current-group()">
        <xsl:text>&#xa;  - </xsl:text>
        <xsl:apply-templates select="." mode="link"/>
      </xsl:for-each>
    </xsl:when>
    <xsl:otherwise>
      <xsl:apply-templates select="." mode="link"/>
    </xsl:otherwise>
  </xsl:choose>
  <xsl:text>&#xa;</xsl:text>
</xsl:template>

<xsl:template match="skos:altLabel" mode="front-matter">
  <xsl:text>altLabel: </xsl:text>
  <xsl:choose>
    <xsl:when test="count(current-group()) gt 1">
      <xsl:for-each select="current-group()">
        <xsl:text>&#xa;  - </xsl:text>
        <xsl:value-of select="."/>
      </xsl:for-each>
    </xsl:when>
    <xsl:otherwise>
      <xsl:value-of select="."/>
    </xsl:otherwise>
  </xsl:choose>
  <xsl:text>&#xa;</xsl:text>
</xsl:template>

<xsl:template match="*" mode="front-matter">
  <!-- Ignore stuff that will be processed in the body -->
</xsl:template>

<xsl:template match="skos:definition" mode="body">
  <xsl:text># Definition&#xa;&#xa;</xsl:text>
  <xsl:for-each select="current-group()">
    <xsl:value-of select="."/>
    <xsl:text>&#xa;&#xa;</xsl:text>
  </xsl:for-each>
</xsl:template>

<xsl:template match="skos:scopeNote" mode="body">
  <xsl:text># Scope note&#xa;&#xa;</xsl:text>
  <xsl:for-each select="current-group()">
    <xsl:value-of select="."/>
    <xsl:text>&#xa;&#xa;</xsl:text>
  </xsl:for-each>
</xsl:template>

<xsl:template match="dct:source" mode="body">
  <xsl:text># Sources&#xa;&#xa;</xsl:text>
  <xsl:for-each select="current-group()">
    <xsl:text>- [</xsl:text>
    <xsl:value-of select="@rdf:resource"/>
    <xsl:text>]&#xa;</xsl:text>
  </xsl:for-each>
  <xsl:text>&#xa;</xsl:text>
</xsl:template>

<xsl:template match="*" mode="body">
  <!-- Ignore stuff already done in front-matter-->
  <!--
  <xsl:text>TODO: </xsl:text>
  <xsl:value-of select="local-name()"/>
  <xsl:text>&#xa;</xsl:text>
  -->
</xsl:template>

<xsl:template match="/">
  <xsl:for-each select="ROOT/rdf:RDF/rdf:Description"><xsl:sort select="@rdf:about"/>
    <xsl:apply-templates select="."/>
  </xsl:for-each>
</xsl:template>
  
</xsl:stylesheet>
